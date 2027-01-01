"use client";

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowLeft,
    ArrowRight,
    Calendar,
    ChevronDown,
    MapPin,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import { getCountries, getStatesByShort } from 'countrycitystatejson/countries';
import { getLGAs } from 'nigeria-location-data';
import { findOneByCode } from 'country-codes-list';

const countries = getCountries()
    .flatMap((country) => {
        const callingData = findOneByCode(country.shortName);
        return callingData
            ? [{
                shortName: country.shortName,
                name: country.name ?? callingData.countryNameEn,
                emoji: country.emoji ?? callingData.flag,
                callingCode: callingData.countryCallingCode,
                phoneLengths: callingData.nationalNumberLengths,
            }]
            : [];
    })
    .sort((first, second) => first.name.localeCompare(second.name));
const fieldClassName = "w-full bg-slate-50 dark:bg-zinc-800/40 border border-slate-100 dark:border-white/5 rounded-2xl py-4 px-5 text-base font-bold text-slate-900 dark:text-white focus:bg-white dark:focus:bg-[#18182d] focus:border-[#47f0d1] focus:ring-4 focus:ring-[#47f0d1]/10 transition-all outline-none";
const getNigerianLgaStateName = (selectedState: string) => {
    if (selectedState === 'Abuja (Federal Capital Territory)') return 'Abuja';
    if (selectedState === 'Nassarawa') return 'Nasarawa';
    return selectedState;
};
const getStoredStateName = (selectedState: string) => {
    if (selectedState === 'Abuja (Federal Capital Territory)') return 'Federal Capital Territory';
    return getNigerianLgaStateName(selectedState);
};

export default function RegisterStep2Page() {
    const router = useRouter();
    const [dob, setDob] = useState('1995-01-01');
    const [phone, setPhone] = useState('');
    const [address, setAddress] = useState('');
    const [country, setCountry] = useState('NG');
    const [state, setState] = useState('');
    const [lga, setLga] = useState('');
    const selectedCountry = countries.find((item) => item.shortName === country) ?? countries[0];
    const acceptedPhoneLengths = country === 'NG'
        ? [...new Set([...selectedCountry.phoneLengths, 11])]
        : selectedCountry.phoneLengths;
    const maxPhoneLength = Math.min(
        15 - selectedCountry.callingCode.length,
        Math.max(...acceptedPhoneLengths),
    );
    const phonePattern = `(?:${acceptedPhoneLengths.map((length) => `\\d{${length}}`).join('|')})`;
    const stateOptions = useMemo(() => getStatesByShort(country) ?? [], [country]);
    const lgaOptions = useMemo(
        () => country === 'NG' && state ? getLGAs(getNigerianLgaStateName(state)) : [],
        [country, state],
    );

    const handleNext = (e: React.FormEvent) => {
        e.preventDefault();
        sessionStorage.setItem('register_dob', dob);
        const nationalPhone = country === 'NG' && /^0\d{10}$/.test(phone) ? phone.slice(1) : phone;
        sessionStorage.setItem('register_phone', `+${selectedCountry.callingCode}${nationalPhone}`);
        sessionStorage.setItem('register_address', address);
        sessionStorage.setItem('register_country', countries.find((item) => item.shortName === country)?.name ?? country);
        sessionStorage.setItem('register_state', country === 'NG' ? getStoredStateName(state) : state);
        sessionStorage.setItem('register_lga', lga);
        router.push('/register/secure');
    };

    return (
        <div className="bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 min-h-screen flex justify-center font-sans">
            <div className="w-full max-w-[430px] h-screen bg-white dark:bg-[#131321] relative overflow-hidden flex flex-col shadow-2xl border-x border-slate-100 dark:border-white/5">

                {/* Decorative Background Glows */}
                <div className="absolute -top-24 -right-24 w-64 h-64 bg-[#47f0d1]/5 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-[#47f0d1]/5 rounded-full blur-3xl pointer-events-none" />

                {/* Header */}
                <header className="pt-14 pb-4 px-8 flex items-center justify-between sticky top-0 bg-white/80 dark:bg-[#131321]/80 backdrop-blur-md z-20 border-slate-100 dark:border-white/5">
                    <button
                        onClick={() => router.back()}
                        className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    {/* <span className="text-sm font-bold text-[#47f0d1] flex items-center gap-1">
                        Step 2 of 3
                    </span> */}
                    <div className="w-10" />
                </header>

                {/* Scrollable Content */}
                <main className="flex-1 px-8 pt-6 pb-8 overflow-y-auto flex flex-col justify-between" style={{ scrollbarWidth: 'none' }}>
                    <div>
                        {/* Title Section */}
                        <div className="mb-8">
                            <h1 className="text-3xl font-black tracking-tight mb-2 bg-gradient-to-br from-slate-950 to-slate-600 dark:from-white dark:to-slate-400 bg-clip-text text-transparent">
                                Personal Details
                            </h1>
                            <p className="text-slate-500 dark:text-zinc-400 text-sm">
                                Provide your legal information to help us secure your eGuy account.
                            </p>
                        </div>

                        {/* Progress Bar */}
                        <div className="mb-8">
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-zinc-800/50 rounded-full overflow-hidden">
                                <div className="h-full bg-[#47f0d1] w-2/3 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(71,240,209,0.4)]" />
                            </div>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleNext} id="step2-form" className="space-y-5">

                            {/* Date of Birth */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-widest ml-1">
                                    Date of Birth
                                </label>
                                <div className="relative group">
                                    <input
                                        className="w-full bg-slate-50 dark:bg-zinc-800/40 border border-slate-100 dark:border-white/5 rounded-2xl py-4 px-5 pl-12 text-base font-bold placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:bg-white dark:focus:bg-[#18182d] focus:border-[#47f0d1] focus:ring-4 focus:ring-[#47f0d1]/10 text-slate-900 dark:text-white transition-all outline-none appearance-none"
                                        type="date"
                                        value={dob}
                                        onChange={(e) => setDob(e.target.value)}
                                    />
                                    <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-600 w-5 h-5 group-focus-within:text-[#47f0d1] transition-colors pointer-events-none" />
                                </div>
                            </div>

                            {/* Phone Number */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-widest ml-1">
                                    Phone Number
                                </label>
                                <div className="grid grid-cols-[20%_minmax(0,1fr)] gap-2">
                                    <div className="relative h-full min-w-0">
                                        <div
                                            aria-hidden="true"
                                            className="flex h-full min-h-[58px] items-center justify-center gap-1 rounded-2xl border border-slate-100 bg-slate-50 px-1 text-xs font-bold text-slate-900 transition-all dark:border-white/5 dark:bg-zinc-800/40 dark:text-white"
                                        >
                                            <span>{selectedCountry.emoji}</span>
                                            <span>+{selectedCountry.callingCode}</span>
                                            <ChevronDown className="h-3 w-3 shrink-0 text-slate-400" />
                                        </div>
                                        <select
                                            id="register-country-code"
                                            aria-label="Country calling code"
                                            title={`${selectedCountry.name} (+${selectedCountry.callingCode})`}
                                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                            value={country}
                                            onChange={(e) => {
                                                setCountry(e.target.value);
                                                setPhone('');
                                                setState('');
                                                setLga('');
                                            }}
                                            required
                                        >
                                            {countries.map((item) => (
                                                <option key={item.shortName} value={item.shortName}>
                                                    {item.emoji} +{item.callingCode} {item.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <input
                                        className="w-full rounded-2xl border border-slate-100 bg-slate-50 px-4 py-4 text-base font-bold text-slate-900 transition-all outline-none placeholder:text-slate-400 focus:border-[#47f0d1] focus:bg-white focus:ring-4 focus:ring-[#47f0d1]/10 dark:border-white/5 dark:bg-zinc-800/40 dark:text-white dark:placeholder:text-zinc-600 dark:focus:bg-[#18182d]"
                                        placeholder={country === 'NG' ? '08012345678' : 'Phone number'}
                                        type="tel"
                                        inputMode="numeric"
                                        pattern={phonePattern}
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, maxPhoneLength))}
                                        maxLength={maxPhoneLength}
                                        required
                                    />
                                </div>
                            </div>

                            {/* State / Province */}
                            <div className="space-y-2">
                                <label htmlFor="register-state" className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-widest ml-1">
                                    State / Province
                                </label>
                                {stateOptions.length > 0 ? (
                                    <select
                                        id="register-state"
                                        className={fieldClassName}
                                        value={state}
                                        onChange={(e) => {
                                            setState(e.target.value);
                                            setLga('');
                                        }}
                                        required
                                    >
                                        <option value="" disabled>Select state / province</option>
                                        {stateOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {country === 'NG' && item === 'Abuja (Federal Capital Territory)'
                                                    ? 'Federal Capital Territory (FCT)'
                                                    : country === 'NG' && item === 'Nassarawa' ? 'Nasarawa' : item}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        id="register-state"
                                        className={fieldClassName}
                                        placeholder="Enter state / province"
                                        value={state}
                                        onChange={(e) => setState(e.target.value)}
                                        maxLength={100}
                                        required
                                    />
                                )}
                            </div>

                            {/* Nigerian LGA */}
                            {country === 'NG' && (
                                <div className="space-y-2">
                                    <label htmlFor="register-lga" className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-widest ml-1">
                                        Local Government Area (LGA)
                                    </label>
                                    <select
                                        id="register-lga"
                                        className={fieldClassName}
                                        value={lga}
                                        onChange={(e) => setLga(e.target.value)}
                                        disabled={!state}
                                        required
                                    >
                                        <option value="" disabled>
                                            {state ? 'Select LGA' : 'Select a state first'}
                                        </option>
                                        {lgaOptions.map((item) => (
                                            <option key={item.name} value={item.name}>{item.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Residential Address */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-widest ml-1">
                                    Residential Address
                                </label>
                                <div className="relative group">
                                    <textarea
                                        className="w-full bg-slate-50 dark:bg-zinc-800/40 border border-slate-100 dark:border-white/5 rounded-2xl py-4 px-5 pl-12 text-base font-bold placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:bg-white dark:focus:bg-[#18182d] focus:border-[#47f0d1] focus:ring-4 focus:ring-[#47f0d1]/10 text-slate-900 dark:text-white transition-all outline-none resize-none"
                                        placeholder="Street, City, State"
                                        rows={3}
                                        value={address}
                                        onChange={(e) => setAddress(e.target.value)}
                                        maxLength={200}
                                        required
                                    />
                                    <MapPin className="absolute left-4 top-5 text-slate-400 dark:text-zinc-600 w-5 h-5 group-focus-within:text-[#47f0d1] transition-colors pointer-events-none" />
                                </div>
                            </div>

                            {/* KYC Info Card */}
                            <div className="flex gap-3 p-4 rounded-2xl bg-[#47f0d1]/5 border border-[#47f0d1]/15">
                                <ShieldCheck className="w-5 h-5 text-[#47f0d1] shrink-0 mt-0.5" />
                                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                                    Your information is encrypted and never shared. We only use this for regulatory compliance (KYC).
                                </p>
                            </div>
                        </form>
                    </div>

                    {/* Footer Actions */}
                    <div className="mt-8 space-y-5">
                        <button
                            type="submit"
                            form="step2-form"
                            className="w-full h-14 bg-[#47f0d1] hover:bg-[#47f0d1]/90 text-[#131321] py-4 rounded-2xl font-black text-lg shadow-[0_10px_30px_rgba(71,240,209,0.25)] hover:shadow-[0_10px_30px_rgba(71,240,209,0.4)] active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <span>Continue</span>
                            <ArrowRight className="w-5 h-5" />
                        </button>

                        <p className="text-center text-sm font-semibold text-slate-400 dark:text-zinc-500">
                            Having trouble?{' '}
                            <button type="button" className="text-[#47f0d1] font-bold hover:underline">
                                Contact Support
                            </button>
                        </p>
                    </div>
                </main>
            </div>
        </div>
    );
}
