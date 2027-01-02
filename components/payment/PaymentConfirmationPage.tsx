"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useTransactionPinSetup } from "@/components/auth/transaction-pin-setup-dialog";
import { useTransactionResultModal } from "@/components/ui/transaction-result-modal";
import { ElectricityReceipt, type ElectricityReceiptData } from "@/components/receipt/electricity-receipt";

const providerLogos: Record<string, string> = {
    MTN: '/mtn.jpeg',
    AIRTEL: '/airtel.jpeg',
    GLO: '/glo.jpeg',
    '9MOBILE': '/9mobile.jpeg',
    DSTV: '/dstv.jpeg',
    GOTV: '/gotv.jpeg',
    STARTIMES: '/StarTimes.jpeg',
};

const getProviderInitials = (providerName: string) => {
    const normalizedProvider = providerName.toUpperCase();
    if (normalizedProvider.length <= 5) return normalizedProvider;
    const words = normalizedProvider.split(/[\s-]+/);
    if (words.length === 1) return normalizedProvider.slice(0, 4);
    return words
        .map((word) => word[0])
        .join('')
        .slice(0, 4);
};

const PaymentConfirmationContent = () => {
    const searchParams = useSearchParams();
    const router = useRouter();

    const type = searchParams.get('type'); // airtime, data, cable
    const amount = searchParams.get('amount');
    const recipient = searchParams.get('recipient') || searchParams.get('phone');
    const provider = searchParams.get('provider') || searchParams.get('network');
    const providerName = provider ?? '';
    const bundleName = searchParams.get('bundleName');
    const verificationId = searchParams.get('verificationId');

    const [isLoading, setIsLoading] = useState(false);
    const [status, setStatus] = useState<'idle' | 'success' | 'error' | 'pending'>('idle');
    const [message, setMessage] = useState('');
    const [pin, setPin] = useState('');
    const [electricityReceipt, setElectricityReceipt] = useState<ElectricityReceiptData | null>(null);
    const idempotencyKeyRef = useRef<string | null>(null);
    const { ensureTransactionPin, transactionPinSetupDialog } = useTransactionPinSetup();
    const { showSuccess, showFailure, transactionResultModal } = useTransactionResultModal();

    useEffect(() => {
        ensureTransactionPin()
            .then((createdPin) => {
                if (createdPin) setPin(createdPin);
            })
            .catch((setupError) => {
                setStatus('error');
                setMessage(setupError instanceof Error ? setupError.message : 'Could not check transaction PIN');
            });
    }, [ensureTransactionPin]);

    // Validate params
    const isValid = type && amount && recipient && provider && (type !== 'electricity' || verificationId);

    const handleConfirm = async () => {
        if (!isValid || isLoading) return;
        setIsLoading(true);
        setMessage('');

        try {
            let endpoint = '';
            let body = {};

             if (type === 'airtime') {
                endpoint = '/api/payments/airtime';
                body = { network: provider, phone: recipient, amount: amount, pin };
            } else if (type === 'data') {
                endpoint = '/api/payments/data';
                const planCode = searchParams.get('plan');
                body = { network: provider, phone: recipient, plan: planCode, amount: amount, pin };
            } else if (type === 'cable') {
                endpoint = '/api/payments/bills';
                // Pass dynamic data from frontend 
                const customerName = searchParams.get('customerName');
                const billsCode = searchParams.get('plan'); // Actual package ID needed by API

                body = {
                    serviceType: billsCode, // The bills_code from SubAndGain (e.g., 'gotv-jinja')
                    provider: provider,     // The service name (e.g., 'gotv')
                    recipient: recipient,   // Smartcard number
                    amount: Number(amount),
                    customerInfo: customerName || 'Customer',
                    pin
                };
            } else if (type === 'electricity') {
                endpoint = '/api/payments/electricity';
                const meterType = searchParams.get('meterType');

                body = {
                    disco: provider,        // The service ID (e.g., 'AEDC')
                    meterType: meterType,   // 'PRE' or 'POST'
                    meterNumber: recipient, // Meter number
                    amount: Number(amount),
                    verificationId,
                    idempotencyKey: idempotencyKeyRef.current || (idempotencyKeyRef.current = crypto.randomUUID()),
                    pin
                };
            }

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Transaction failed');
            }

            if (type === 'electricity') {
                const receiptData: ElectricityReceiptData = {
                    disco: data.disco || provider || '',
                    providerName: data.providerName || data.disco || provider,
                    customerName: data.customerName || null,
                    meterNumber: data.meterNumber || recipient || '',
                    meterType: (data.meterType || searchParams.get('meterType') || 'PRE') as 'PRE' | 'POST',
                    amount: Number(data.amount ?? amount),
                    meterToken: data.meterToken || null,
                    reference: data.reference,
                    providerReference: data.providerReference || null,
                    createdAt: data.createdAt || new Date().toISOString(),
                    status: data.status || 'approved',
                    message: data.message,
                };
                setElectricityReceipt(receiptData);
                if (data.status === 'pending') {
                    setStatus('pending');
                    setMessage(data.message || 'Your payment is awaiting provider confirmation.');
                    return;
                }
                if (['failed', 'cancelled'].includes(data.status)) {
                    throw new Error(data.message || 'The electricity provider could not complete this payment');
                }
                setStatus('success');
                setMessage(data.message || 'Electricity payment approved');
                return;
            }

            setStatus('success');
            setMessage('Transaction Successful!');
            showSuccess({
                title: "Transaction Successful",
                description: "Your payment has been processed.",
                amount: Number(amount),
                service: `${provider} ${type}`,
                onClose: () => router.push('/dashboard'),
            });

        } catch (error: any) {
            setStatus('error');
            const description = error.message || 'Something went wrong';
            setMessage(description);
            showFailure({
                title: "Transaction Failed",
                description,
                errorCode: "PAYMENT_ERROR",
                onClose: () => {
                    setStatus('idle');
                    setMessage('');
                },
            });
        } finally {
            setIsLoading(false);
        }
    };

    const refreshElectricityStatus = async () => {
        if (!electricityReceipt?.reference || isLoading) return;
        setIsLoading(true);
        try {
            const response = await fetch(
                `/api/payments/electricity/status?reference=${encodeURIComponent(electricityReceipt.reference)}`,
            );
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not check payment status");
            setElectricityReceipt((current) => current ? {
                ...current,
                disco: data.disco || current.disco,
                providerName: data.providerName || current.providerName,
                customerName: data.customerName ?? current.customerName,
                meterNumber: data.meterNumber || current.meterNumber,
                meterType: data.meterType || current.meterType,
                amount: data.amount ?? current.amount,
                meterToken: data.meterToken ?? current.meterToken,
                providerReference: data.providerReference ?? current.providerReference,
                status: data.status || current.status,
                message: data.message,
            } : current);
            setStatus(data.status === "completed" ? "success" : data.status === "failed" ? "error" : "pending");
            setMessage(data.message || "");
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Could not check payment status");
        } finally {
            setIsLoading(false);
        }
    };

    if (status === 'success' || status === 'pending') {
        return (
            <>
            {transactionPinSetupDialog}
            {transactionResultModal}
            <div className="bg-background-light dark:bg-background-dark text-slate-900 dark:text-slate-100 min-h-screen flex items-center justify-center font-[Manrope]">
                <div className="w-full max-w-lg space-y-5 p-5">
                    {type === 'electricity' && electricityReceipt ? (
                        <>
                            <ElectricityReceipt transaction={electricityReceipt} />
                            {status === 'pending' && (
                                <button
                                    onClick={() => { void refreshElectricityStatus(); }}
                                    disabled={isLoading}
                                    className="w-full rounded-xl border border-primary/30 bg-primary/10 px-5 py-3 font-bold text-primary disabled:opacity-50"
                                >
                                    {isLoading ? "Checking provider status..." : "Refresh payment status"}
                                </button>
                            )}
                            <button
                                onClick={() => router.push('/transactions')}
                                className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-background-dark"
                            >
                                View transaction history
                            </button>
                        </>
                    ) : (
                    <div className="text-center p-8">
                        <div className="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                            <CheckCircle className="w-10 h-10 text-green-500" />
                        </div>
                        <h2 className="text-2xl font-bold mb-2">Payment Successful!</h2>
                        <p className="text-slate-500 mb-8">Your transaction has been processed.</p>
                        <button
                            onClick={() => router.push('/dashboard')}
                            className="bg-primary text-background-dark font-bold py-3 px-8 rounded-xl"
                        >
                            Back to Dashboard
                        </button>
                    </div>
                    )}
                </div>
            </div>
                </>
        );
    }

    if (status === 'error' && type === 'electricity' && electricityReceipt) {
        return (
            <div className="min-h-screen bg-background-dark px-5 py-10 text-slate-100">
                <div className="mx-auto max-w-lg space-y-5">
                    <ElectricityReceipt transaction={{ ...electricityReceipt, status: 'failed', message }} />
                    <button
                        onClick={() => router.push('/transactions')}
                        className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-background-dark"
                    >
                        View transaction history
                    </button>
                </div>
            </div>
        );
    }

    return (
        <>
        {transactionPinSetupDialog}
        {transactionResultModal}
        <div className="bg-background-light dark:bg-background-dark text-slate-900 dark:text-slate-100 min-h-screen flex items-center justify-center font-[Manrope]">
            {/* Background/Backdrop */}
            <div className="fixed inset-0 w-full h-full bg-[#10221ecc] backdrop-blur-[24px]"></div>

            {/* Modal Content */}
            <div className="w-full max-w-md mx-auto rounded-t-xl sm:rounded-xl border-t sm:border border-white/10 shadow-2xl relative overflow-hidden bg-[#10221ecc] z-10">

                <div className="px-6 py-10">
                    {/* Header */}
                    <div className="text-center mb-8">
                        <h2 className="text-white text-lg font-bold tracking-tight mb-2">
                            Confirm Transaction
                        </h2>
                        <p className="text-primary/70 text-sm font-medium uppercase tracking-wider">
                            {type === 'airtime' ? 'Airtime Top-up' : type === 'data' ? 'Data Bundle' : type === 'electricity' ? 'Electricity Bill' : 'Cable Subscription'}
                        </p>
                    </div>

                    {/* Main Icon & Provider */}
                    <div className="flex flex-col items-center mb-10">
                        <div className="mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-white p-2 shadow-lg shadow-black/10">
                            {providerLogos[providerName.toUpperCase()] ? (
                                <Image
                                    src={providerLogos[providerName.toUpperCase()]}
                                    alt={`${providerName} logo`}
                                    width={64}
                                    height={64}
                                    className="h-full w-full rounded-full object-contain"
                                />
                            ) : (
                                <span
                                    aria-label={`${providerName || 'Service'} provider`}
                                    className="flex h-full w-full items-center justify-center rounded-full bg-primary/15 px-1 text-center text-sm font-extrabold tracking-tight text-primary"
                                >
                                    {getProviderInitials(providerName)}
                                </span>
                            )}
                        </div>
                        <h3 className="text-white text-xl font-bold uppercase">{providerName}</h3>
                        {bundleName && <p className="text-white/60 text-sm mt-1">{bundleName}</p>}
                    </div>

                    {/* Transaction Details */}
                    <div className="bg-white/5 rounded-xl p-5 mb-8 border border-white/5">
                        <div className="space-y-4">
                            <div className="flex justify-between items-center">
                                <span className="text-white/50 text-sm">Recipient</span>
                                <span className="text-white font-medium text-sm">{recipient}</span>
                            </div>
                            {type === 'electricity' && (
                                <div className="flex justify-between items-center">
                                    <span className="text-white/50 text-sm">Meter type</span>
                                    <span className="text-white font-medium text-sm">
                                        {searchParams.get('meterType') === 'POST' ? 'Postpaid' : 'Prepaid'}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between items-center">
                                <span className="text-white/50 text-sm">Service Fee</span>
                                <span className="text-white font-medium text-sm">₦0.00</span>
                            </div>
                            <div className="pt-4 border-t border-white/10 flex justify-between items-center">
                                <span className="text-white font-bold">Total Amount</span>
                                <span className="text-primary text-2xl font-extrabold tracking-tight">
                                    ₦{Number(amount).toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Error Message */}
                    {status === 'error' && (
                        <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6 flex items-center gap-3">
                            <AlertCircle className="w-5 h-5 text-red-500" />
                            <p className="text-red-500 text-sm font-medium">{message}</p>
                        </div>
                    )}

                    {/* Authorization Section */}
                    {!isLoading && (
                        <div className="mb-10">
                            <p className="text-center text-white/60 text-xs uppercase tracking-widest font-bold mb-4">
                                Enter 4-Digit Transaction PIN
                            </p>
                            <div className="flex justify-center py-2">
                                <InputOTP
                                    maxLength={4}
                                    value={pin}
                                    onChange={(value) => setPin(value)}
                                >
                                    <InputOTPGroup className="gap-3">
                                        {[0, 1, 2, 3].map((i) => (
                                            <InputOTPSlot
                                                key={i}
                                                index={i}
                                                masked
                                                className="w-12 h-12 text-xl font-bold border-2 border-white/10 rounded-xl bg-white/5 text-white data-[active=true]:border-primary data-[active=true]:ring-primary/20 transition-all text-center"
                                            />
                                        ))}
                                    </InputOTPGroup>
                                </InputOTP>
                            </div>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="space-y-4">
                        <button
                            onClick={handleConfirm}
                            disabled={!isValid || isLoading || pin.length !== 4 || status === 'error'}
                            className="w-full bg-primary hover:bg-primary/90 text-background-dark font-extrabold py-4 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isLoading ? <Loader2 className="animate-spin" /> : (
                                <>
                                    <span>Confirm Payment</span>
                                    <span className="material-icons-round text-xl">arrow_forward</span>
                                </>
                            )}
                        </button>

                        <button
                            onClick={() => router.back()}
                            className="w-full pt-4 text-white/40 text-sm font-medium hover:text-white/60 transition-colors cursor-pointer"
                        >
                            Cancel &amp; Return
                        </button>
                    </div>

                </div>
            </div>
        </div>
        </>
    );
};

const PaymentConfirmationPage = () => {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#10221e] text-primary"><Loader2 className="animate-spin w-10 h-10" /></div>}>
            <PaymentConfirmationContent />
        </Suspense>
    )
}

export default PaymentConfirmationPage;
