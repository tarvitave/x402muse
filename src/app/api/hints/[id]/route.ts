import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { getWalletSession } from '@/lib/session';
import { currentDayStart } from '@/lib/answerMatch';

// Record that this player opened the hint today (counts against their points).
async function recordUnlock(userId: string, hintId: string, paintingId: string) {
  const periodStart = currentDayStart();
  await prisma.hintUnlock.upsert({
    where: { userId_hintId_periodStart: { userId, hintId, periodStart } },
    update: {},
    create: { userId, hintId, paintingId, periodStart },
  });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Hints belong to a signed-in wallet: the payer is credited and hints used are counted.
  const wallet = await getWalletSession(req);
  if (!wallet) {
    return NextResponse.json({ error: 'Sign in with your wallet to open hints' }, { status: 401 });
  }

  const hint = await prisma.hint.findUnique({ where: { id } });
  if (!hint) {
    return NextResponse.json({ error: 'Hint not found' }, { status: 404 });
  }

  // Already opened today: show it again without charging twice.
  const already = await prisma.hintUnlock.findUnique({
    where: { userId_hintId_periodStart: { userId: wallet, hintId: hint.id, periodStart: currentDayStart() } },
  });
  if (already) {
    return NextResponse.json({ content: hint.content });
  }

  const treasuryWallet = process.env.TREASURY_WALLET_ADDRESS;
  const signature = req.headers.get('X-Payment-Signature');

  if (!treasuryWallet) {
    // No treasury configured: free access (demo mode), still counted as a hint used.
    await recordUnlock(wallet, hint.id, hint.paintingId);
    return NextResponse.json({ content: hint.content });
  }

  if (!signature) {
    // No payment signature: return 402 with payment info
    const responseBody = {
      error: 'Payment Required',
      paymentRequest: {
        amount: hint.costSol,
        currency: 'SOL',
        recipient: treasuryWallet,
        resourceId: hint.id,
      },
    };

    return new NextResponse(JSON.stringify(responseBody), {
      status: 402,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `x402 token="SOL", amount="${hint.costSol}", address="${treasuryWallet}"`,
      },
    });
  }

  if (signature.length > 120) {
    return NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 });
  }

  // Cheap check first; the unique index on txSignature is what actually enforces it.
  const used = await prisma.hintPayment.findUnique({ where: { txSignature: signature } });
  if (used) {
    return NextResponse.json({ error: 'This payment has already been used' }, { status: 400 });
  }

  let receivedSol: number;
  try {
    const connection = new Connection(process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com');

    // Retry fetching the transaction — client skips confirmTransaction so the tx
    // may still be in flight when we receive the signature. Retry for up to ~20s.
    let tx = null;
    for (let i = 0; i < 10; i++) {
      tx = await connection.getTransaction(signature, {
        maxSupportedTransactionVersion: 0,
        commitment: 'confirmed',
      });
      if (tx) break;
      await new Promise((r) => setTimeout(r, 2000));
    }

    if (!tx || !tx.meta || tx.meta.err !== null) {
      throw new Error('Invalid or failed transaction');
    }

    const accountKeys = tx.transaction.message.getAccountKeys();

    // The signed-in wallet must be the one that paid (fee payer is account 0).
    if (!accountKeys.staticAccountKeys[0]?.equals(new PublicKey(wallet))) {
      throw new Error('Payment was not made by the signed-in wallet');
    }

    // Verify the recipient received the expected amount
    const treasuryKey = new PublicKey(treasuryWallet);
    const treasuryIndex = accountKeys.staticAccountKeys.findIndex((key) => key.equals(treasuryKey));
    if (treasuryIndex === -1) {
      throw new Error('Treasury wallet not found in transaction');
    }

    const preBalance = tx.meta.preBalances[treasuryIndex];
    const postBalance = tx.meta.postBalances[treasuryIndex];
    receivedSol = (postBalance - preBalance) / LAMPORTS_PER_SOL;

    if (receivedSol < hint.costSol) {
      throw new Error(`Insufficient payment: received ${receivedSol} SOL, expected ${hint.costSol} SOL`);
    }
  } catch (error) {
    console.error('Transaction verification failed:', error);
    return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 });
  }

  // Record the payment before revealing the hint. The unique txSignature stops a
  // payment being counted twice, even by two requests at the same moment.
  try {
    await prisma.hintPayment.create({
      data: { userId: wallet, hintId: hint.id, amountSol: receivedSol, txSignature: signature },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'This payment has already been used' }, { status: 400 });
    }
    console.error('HintPayment.create failed:', err);
    return NextResponse.json({ error: 'Could not record payment, please contact support' }, { status: 500 });
  }

  await recordUnlock(wallet, hint.id, hint.paintingId);
  console.log(`HintPayment recorded: ${receivedSol} SOL for hint ${hint.id}`);
  return NextResponse.json({ content: hint.content, recordedSol: receivedSol });
}
