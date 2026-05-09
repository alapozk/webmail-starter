import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { FormEventHandler, useState } from 'react';

type Preset = {
    label: string;
    hint?: string;
    imap_host: string;
    imap_port: number;
    imap_use_ssl: boolean;
    smtp_host: string;
    smtp_port: number;
    smtp_encryption: 'tls' | 'ssl' | 'none';
};

const presets: Record<string, Preset> = {
    custom: {
        label: 'Custom / Mailcow',
        imap_host: '',
        imap_port: 993,
        imap_use_ssl: true,
        smtp_host: '',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
    gmail: {
        label: 'Gmail',
        hint: 'Wajib pakai App Password (bukan password Gmail biasa). Aktifkan 2FA dulu di myaccount.google.com/security, lalu generate di myaccount.google.com/apppasswords.',
        imap_host: 'imap.gmail.com',
        imap_port: 993,
        imap_use_ssl: true,
        smtp_host: 'smtp.gmail.com',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
    outlook: {
        label: 'Outlook / Hotmail',
        hint: 'Pakai password akun Microsoft. Untuk akun dengan 2FA, generate App Password di account.microsoft.com/security.',
        imap_host: 'outlook.office365.com',
        imap_port: 993,
        imap_use_ssl: true,
        smtp_host: 'smtp.office365.com',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
    yahoo: {
        label: 'Yahoo Mail',
        hint: 'Wajib pakai App Password Yahoo Mail.',
        imap_host: 'imap.mail.yahoo.com',
        imap_port: 993,
        imap_use_ssl: true,
        smtp_host: 'smtp.mail.yahoo.com',
        smtp_port: 587,
        smtp_encryption: 'tls',
    },
};

export default function Register() {
    const [preset, setPreset] = useState<keyof typeof presets>('gmail');
    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',

        imap_host: presets.gmail.imap_host,
        imap_port: presets.gmail.imap_port,
        imap_username: '',
        imap_password: '',
        imap_use_ssl: presets.gmail.imap_use_ssl,
        smtp_host: presets.gmail.smtp_host,
        smtp_port: presets.gmail.smtp_port,
        smtp_username: '',
        smtp_password: '',
        smtp_encryption: presets.gmail.smtp_encryption as 'tls' | 'ssl' | 'none',
    });

    const applyPreset = (name: keyof typeof presets) => {
        setPreset(name);
        const p = presets[name];
        setData((prev) => ({
            ...prev,
            imap_host: p.imap_host,
            imap_port: p.imap_port,
            imap_use_ssl: p.imap_use_ssl,
            smtp_host: p.smtp_host,
            smtp_port: p.smtp_port,
            smtp_encryption: p.smtp_encryption,
        }));
    };

    const mirrorEmailToMail = () => {
        setData((prev) => ({
            ...prev,
            imap_username: prev.email,
            smtp_username: prev.email,
        }));
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('register'), {
            onFinish: () => reset('password', 'password_confirmation', 'imap_password', 'smtp_password'),
        });
    };

    return (
        <GuestLayout>
            <Head title="Register" />

            <p className="mb-4 text-sm text-gray-600">
                Bikin akun webmail di sini, terus isi credential IMAP/SMTP akun email kamu (Gmail App Password / Mailcow / dll).
                Password IMAP & SMTP disimpan ter-enkripsi (Laravel <code>encrypted</code> cast).
            </p>

            <form onSubmit={submit} className="space-y-4">
                <div>
                    <InputLabel htmlFor="name" value="Nama" />
                    <TextInput
                        id="name"
                        name="name"
                        value={data.name}
                        className="mt-1 block w-full"
                        autoComplete="name"
                        isFocused
                        onChange={(e) => setData('name', e.target.value)}
                        required
                    />
                    <InputError message={errors.name} className="mt-2" />
                </div>

                <div>
                    <InputLabel htmlFor="email" value="Email login (untuk webmail ini)" />
                    <TextInput
                        id="email"
                        type="email"
                        name="email"
                        value={data.email}
                        className="mt-1 block w-full"
                        autoComplete="username"
                        onChange={(e) => setData('email', e.target.value)}
                        required
                    />
                    <InputError message={errors.email} className="mt-2" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <InputLabel htmlFor="password" value="Password webmail" />
                        <TextInput
                            id="password"
                            type="password"
                            name="password"
                            value={data.password}
                            className="mt-1 block w-full"
                            autoComplete="new-password"
                            onChange={(e) => setData('password', e.target.value)}
                            required
                        />
                        <InputError message={errors.password} className="mt-2" />
                    </div>

                    <div>
                        <InputLabel htmlFor="password_confirmation" value="Konfirmasi password" />
                        <TextInput
                            id="password_confirmation"
                            type="password"
                            name="password_confirmation"
                            value={data.password_confirmation}
                            className="mt-1 block w-full"
                            autoComplete="new-password"
                            onChange={(e) => setData('password_confirmation', e.target.value)}
                            required
                        />
                        <InputError message={errors.password_confirmation} className="mt-2" />
                    </div>
                </div>

                <hr className="my-2" />

                <div>
                    <div className="flex items-center justify-between">
                        <InputLabel value="Provider IMAP/SMTP" />
                        <button
                            type="button"
                            onClick={mirrorEmailToMail}
                            className="text-xs text-indigo-600 hover:underline"
                        >
                            Pakai email di atas sebagai username IMAP &amp; SMTP
                        </button>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2">
                        {Object.entries(presets).map(([key, p]) => (
                            <button
                                type="button"
                                key={key}
                                onClick={() => applyPreset(key as keyof typeof presets)}
                                className={
                                    'rounded-md border px-3 py-1.5 text-xs ' +
                                    (preset === key
                                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50')
                                }
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    {presets[preset].hint && (
                        <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                            {presets[preset].hint}
                        </p>
                    )}
                </div>

                <fieldset className="rounded-md border border-gray-200 p-3">
                    <legend className="px-1 text-xs font-semibold text-gray-500">IMAP (incoming)</legend>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                            <InputLabel htmlFor="imap_host" value="Host" />
                            <TextInput
                                id="imap_host"
                                value={data.imap_host}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('imap_host', e.target.value)}
                                required
                            />
                            <InputError message={errors.imap_host} className="mt-1" />
                        </div>
                        <div>
                            <InputLabel htmlFor="imap_port" value="Port" />
                            <TextInput
                                id="imap_port"
                                type="number"
                                value={data.imap_port}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('imap_port', Number(e.target.value))}
                                required
                            />
                            <InputError message={errors.imap_port} className="mt-1" />
                        </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                        <div>
                            <InputLabel htmlFor="imap_username" value="Username" />
                            <TextInput
                                id="imap_username"
                                value={data.imap_username}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('imap_username', e.target.value)}
                                required
                            />
                            <InputError message={errors.imap_username} className="mt-1" />
                        </div>
                        <div>
                            <InputLabel htmlFor="imap_password" value="Password (App Password kalau Gmail)" />
                            <TextInput
                                id="imap_password"
                                type="password"
                                value={data.imap_password}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('imap_password', e.target.value)}
                                required
                            />
                            <InputError message={errors.imap_password} className="mt-1" />
                        </div>
                    </div>

                    <label className="mt-3 inline-flex items-center text-xs text-gray-700">
                        <input
                            type="checkbox"
                            checked={data.imap_use_ssl}
                            onChange={(e) => setData('imap_use_ssl', e.target.checked)}
                            className="mr-2 rounded border-gray-300 text-indigo-600"
                        />
                        Gunakan SSL/TLS (rekomen ON, port 993)
                    </label>
                </fieldset>

                <fieldset className="rounded-md border border-gray-200 p-3">
                    <legend className="px-1 text-xs font-semibold text-gray-500">SMTP (outgoing)</legend>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                            <InputLabel htmlFor="smtp_host" value="Host" />
                            <TextInput
                                id="smtp_host"
                                value={data.smtp_host}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('smtp_host', e.target.value)}
                                required
                            />
                            <InputError message={errors.smtp_host} className="mt-1" />
                        </div>
                        <div>
                            <InputLabel htmlFor="smtp_port" value="Port" />
                            <TextInput
                                id="smtp_port"
                                type="number"
                                value={data.smtp_port}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('smtp_port', Number(e.target.value))}
                                required
                            />
                            <InputError message={errors.smtp_port} className="mt-1" />
                        </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                        <div>
                            <InputLabel htmlFor="smtp_username" value="Username" />
                            <TextInput
                                id="smtp_username"
                                value={data.smtp_username}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('smtp_username', e.target.value)}
                                required
                            />
                            <InputError message={errors.smtp_username} className="mt-1" />
                        </div>
                        <div>
                            <InputLabel htmlFor="smtp_password" value="Password" />
                            <TextInput
                                id="smtp_password"
                                type="password"
                                value={data.smtp_password}
                                className="mt-1 block w-full"
                                onChange={(e) => setData('smtp_password', e.target.value)}
                                required
                            />
                            <InputError message={errors.smtp_password} className="mt-1" />
                        </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-xs text-gray-700">
                        <span>Encryption:</span>
                        {(['tls', 'ssl', 'none'] as const).map((opt) => (
                            <label key={opt} className="inline-flex items-center">
                                <input
                                    type="radio"
                                    name="smtp_encryption"
                                    value={opt}
                                    checked={data.smtp_encryption === opt}
                                    onChange={() => setData('smtp_encryption', opt)}
                                    className="mr-1 text-indigo-600"
                                />
                                {opt.toUpperCase()}
                            </label>
                        ))}
                    </div>
                </fieldset>

                <div className="mt-4 flex items-center justify-end">
                    <Link
                        href={route('login')}
                        className="rounded-md text-sm text-gray-600 underline hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                    >
                        Sudah punya akun?
                    </Link>

                    <PrimaryButton className="ms-4" disabled={processing}>
                        Daftar
                    </PrimaryButton>
                </div>
            </form>
        </GuestLayout>
    );
}
