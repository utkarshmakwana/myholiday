import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Modal, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { C, S } from '../theme';
import { LOGO, SUPPORT } from '../data/catalog';
import { Badge, Button, Card, Checkbox, ChipRow, Field, KV, Notice, Screen, statusTone } from '../components/ui';
import { MemberRow } from '../lib/supabase';
import { Profile } from '../lib/types';
import {
  cardStatus,
  digits,
  findMemberByEmail,
  findMemberById,
  findMemberByPhone,
  fmtDate,
  isValidEmail,
  isValidISO,
  last10,
  loginWithPin,
  maskPhone,
  submitLead,
  updateMember,
} from '../lib/api';
import { getLocal, migrateMemberData, refNo, removeLocal, setLocal, uid } from '../lib/store';

export const COUNTRIES = [
  { code: '+91', name: 'India', len: 10 },
  { code: '+971', name: 'United Arab Emirates', len: 9 },
  { code: '+1', name: 'USA / Canada', len: 10 },
  { code: '+44', name: 'United Kingdom', len: 10 },
  { code: '+65', name: 'Singapore', len: 8 },
  { code: '+61', name: 'Australia', len: 9 },
  { code: '+974', name: 'Qatar', len: 8 },
  { code: '+966', name: 'Saudi Arabia', len: 9 },
];

export const emptyProfile = (): Profile => ({
  name: '',
  countryCode: '+91',
  phone: '',
  email: '',
  emailVerified: false,
  dob: '',
  gender: '',
  address: '',
  city: '',
  state: '',
  pin: '',
});

/** Builds the app profile for a member, keeping any personal details saved on this device. */
export async function profileForMember(m: MemberRow): Promise<Profile> {
  const saved = await getLocal<Profile | null>(`profile:${m.membership_id}`, null);
  return { ...emptyProfile(), ...saved, name: saved?.name || m.name, phone: last10(m.phone), email: saved?.email || m.email };
}

export function CountryPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={{ borderWidth: 1, borderColor: C.inputBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: '#F9FAFB' }} accessibilityLabel="Select country code">
        <Text style={{ fontSize: 14, fontWeight: '800', color: C.text }}>{value} ▾</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity activeOpacity={1} onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '70%' }}>
            <Text style={[S.h2, { marginBottom: 8 }]}>Select country code</Text>
            <FlatList
              data={COUNTRIES}
              keyExtractor={(c) => c.code}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => {
                    onChange(item.code);
                    setOpen(false);
                  }}
                  style={[S.between, { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border }]}
                >
                  <Text style={S.h3}>{item.name}</Text>
                  <Text style={[S.h3, { color: item.code === value ? C.primary : C.sub }]}>{item.code}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const phoneError = (cc: string, phone: string) => {
  const len = COUNTRIES.find((c) => c.code === cc)?.len || 10;
  const d = digits(phone);
  if (cc === '+91' && !/^[6-9]\d{9}$/.test(d)) return 'Enter a valid 10-digit Indian mobile number';
  if (d.length < len - 1 || d.length > len + 1) return `Enter a valid mobile number for ${cc}`;
  return null;
};

function Brand({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <Image source={LOGO} style={{ width: 170, height: 52 }} resizeMode="contain" />
      <Text style={[S.h1, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[S.body, { textAlign: 'center' }]}>{subtitle}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- Login
export function LoginScreen() {
  const { navigate, t } = useApp();
  const [mode, setMode] = useState<'Mobile' | 'Email'>('Mobile');
  const [cc, setCc] = useState('+91');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const go = () => {
    if (mode === 'Mobile') {
      const e = phoneError(cc, phone);
      if (e) return setError(e);
      navigate('Otp', { purpose: 'login', channel: 'mobile', countryCode: cc, phone: digits(phone) });
    } else {
      if (!isValidEmail(email)) return setError('Enter a valid email address');
      navigate('Otp', { purpose: 'login', channel: 'email', email: email.trim() });
    }
  };

  return (
    <Screen back={null}>
      <Brand title="Welcome to My Holidayz" subtitle="Login with your registered mobile number to manage your membership and holidays." />
      <Card style={{ gap: 12 }}>
        <ChipRow options={['Mobile', 'Email']} value={mode} onChange={(v) => { setMode(v as 'Mobile' | 'Email'); setError(null); }} scroll={false} />
        {mode === 'Mobile' ? (
          <View style={{ gap: 6 }}>
            <Text style={S.label}>REGISTERED MOBILE NUMBER</Text>
            <View style={S.row}>
              <CountryPicker value={cc} onChange={setCc} />
              <TextInput
                value={phone}
                onChangeText={(v) => { setPhone(v); setError(null); }}
                placeholder="98XXXXXXXX"
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
                autoComplete="tel"
                maxLength={13}
                style={{ flex: 1, backgroundColor: '#F9FAFB', borderWidth: 1, borderColor: error ? C.accent : C.inputBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: C.text }}
              />
            </View>
          </View>
        ) : (
          <Field label="REGISTERED EMAIL ADDRESS" value={email} onChangeText={(v) => { setEmail(v); setError(null); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        )}
        {error ? <Text style={{ color: C.accent, fontSize: 12, fontWeight: '600' }}>{error}</Text> : null}
        <Button title={`${t('continue')} – get OTP`} onPress={go} />
        <Button title="Login with Membership ID & PIN" variant="outline" onPress={() => navigate('PinLogin')} />
      </Card>

      <Card style={{ gap: 2, paddingVertical: 6 }}>
        <LinkRow text="I already have a membership – activate app access" onPress={() => navigate('VerifyMember')} />
        <LinkRow text="New to My Holidayz? Register as a new member" onPress={() => navigate('Register')} />
        <LinkRow text="Forgot account / account recovery" onPress={() => navigate('Recovery')} />
        <LinkRow text="Contact support" onPress={() => navigate('Support')} />
      </Card>
      <LegalLinks />
    </Screen>
  );
}

function LinkRow({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[S.between, { paddingVertical: 12 }]}>
      <Text style={[S.body, { color: C.text, fontWeight: '700', flex: 1 }]}>{text}</Text>
      <Text style={{ color: '#9CA3AF', fontSize: 20 }}>›</Text>
    </TouchableOpacity>
  );
}

export function LegalLinks() {
  const { navigate } = useApp();
  return (
    <Text style={[S.small, { textAlign: 'center' }]}>
      By continuing you agree to our{' '}
      <Text style={S.link} onPress={() => navigate('Legal', { doc: 'terms' })}>
        Terms & Conditions
      </Text>{' '}
      and{' '}
      <Text style={S.link} onPress={() => navigate('Legal', { doc: 'privacy' })}>
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

// ---------------------------------------------------------------- OTP
const OTP_TTL = 5 * 60; // seconds an OTP stays valid
const RESEND_AFTER = 30;
const MAX_ATTEMPTS = 5;

/**
 * OTP verification. No SMS gateway is connected yet, so this runs in test mode:
 * a random code is generated on the device and auto-filled, the same way Android SMS autofill would.
 * Swap `sendOtp` for the SMS provider's API to go live.
 */
export function OtpScreen({ params }: { params?: any }) {
  const app = useApp();
  const { goBack, navigate, signIn, member, profile, popToRoot, saveProfile, setMember, saveRequest, notify, memberKey } = app;
  const p = params || {};
  const target = p.channel === 'email' ? p.email : `${p.countryCode || '+91'} ${p.phone}`;
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ code: string; at: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const sendOtp = () => {
    const c = Math.floor(100000 + Math.random() * 900000).toString();
    setSent({ code: c, at: Date.now() });
    setCode('');
    setAttempts(0);
    setError(null);
    // simulate SMS retriever autofill
    setTimeout(() => setCode(c), 1200);
  };

  useEffect(() => {
    sendOtp();
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  const elapsed = sent ? Math.floor((now - sent.at) / 1000) : 0;
  const resendIn = Math.max(0, RESEND_AFTER - elapsed);
  const expiresIn = Math.max(0, OTP_TTL - elapsed);

  const verify = async () => {
    if (!sent) return;
    if (code.length !== 6) return setError('Enter the 6-digit OTP');
    if (expiresIn === 0) return setError('This OTP has expired. Tap Resend OTP to get a new one.');
    if (attempts >= MAX_ATTEMPTS) return setError('Too many incorrect attempts. Please request a new OTP.');
    if (code !== sent.code) {
      setAttempts((a) => a + 1);
      return setError(`Incorrect OTP. ${MAX_ATTEMPTS - attempts - 1} attempt(s) left.`);
    }
    setBusy(true);
    try {
      await onVerified();
    } catch (e: any) {
      Alert.alert('Something went wrong', e?.message || 'Please check your internet connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const onVerified = async () => {
    const purpose: string = p.purpose || 'login';
    if (purpose === 'register') {
      const reg: Profile = p.registration;
      const { error } = await submitLead({
        name: reg.name,
        phone: `${reg.countryCode} ${reg.phone}`,
        email: reg.email,
        city: reg.city,
        plan: 'New member registration (app)',
        notes: [`DOB: ${reg.dob}`, `Address: ${reg.address}, ${reg.city}, ${reg.state} ${reg.pin}`, `Gender: ${reg.gender || 'Not specified'}`, 'Accepted T&C and Privacy Policy'],
      });
      if (error) throw new Error(`We couldn't submit your registration (${error}). Please try again.`);
      await setLocal(`prospect:${reg.phone}`, reg);
      await setLocal(`prospect-email:${reg.email.toLowerCase()}`, reg.phone);
      await signIn(reg, null);
      return;
    }
    if (purpose === 'verify-member') {
      const m = await findMemberById(p.membershipId);
      if (!m) throw new Error('Membership not found');
      const prof = await profileForMember(m);
      await setLocal(`profile:${m.membership_id}`, prof);
      // a prospect linking their membership keeps their tickets, wishlist, family etc.
      if (profile && !member) await migrateMemberData(memberKey, m.membership_id);
      await signIn(prof, m);
      notify({ category: 'Membership', title: 'App access activated', body: `Membership ${m.membership_id} is now linked to this app.` });
      return;
    }
    if (purpose === 'change-mobile') {
      const newPhone = `${p.countryCode} ${p.phone}`;
      if (member) {
        await updateMember(member.membership_id, { phone: newPhone }); // throws on failure – nothing local changes
        setMember({ ...member, phone: newPhone });
      }
      if (profile) {
        const next = { ...profile, phone: p.phone, countryCode: p.countryCode };
        if (!member) {
          // prospects are keyed by phone: move their saved profile and data to the new number
          await migrateMemberData(memberKey, `P-${last10(p.phone)}`);
          await removeLocal(`prospect:${profile.phone}`);
          await setLocal(`prospect:${p.phone}`, next);
          if (next.email) await setLocal(`prospect-email:${next.email.toLowerCase()}`, p.phone);
        } else await setLocal(`profile:${member.membership_id}`, next);
        await saveProfile(next);
      }
      saveRequest({ id: uid(), number: refNo('MYH-REQ'), kind: 'Mobile Change', details: `Registered mobile changed to ${newPhone} after OTP verification`, status: 'Completed', createdAt: new Date().toISOString() });
      notify({ category: 'Membership', title: 'Mobile number updated', body: `Your registered mobile number is now ${newPhone}.` });
      popToRoot();
      Alert.alert('Mobile number updated', `Your registered mobile number is now ${newPhone}.`);
      return;
    }
    // login
    const m = p.channel === 'email' ? await findMemberByEmail(p.email) : await findMemberByPhone(p.phone);
    if (m) {
      const prof = await profileForMember(m);
      await signIn(prof, m);
      return;
    }
    const prospectPhone = p.channel === 'email' ? await getLocal<string | null>(`prospect-email:${String(p.email).toLowerCase()}`, null) : p.phone;
    if (prospectPhone) {
      const prospect = await getLocal<Profile | null>(`prospect:${prospectPhone}`, null);
      if (prospect) {
        await signIn(prospect, null);
        return;
      }
    }
    setNotFound(true);
  };

  if (notFound)
    return (
      <Screen title="No account found">
        <Card style={{ gap: 10 }}>
          <Text style={S.h2}>We couldn’t find an account for {target}</Text>
          <Text style={S.body}>If you purchased a My Holidayz membership with a different number, verify it with your membership ID. Otherwise, register as a new member.</Text>
          <Button title="I have a membership – verify it" onPress={() => navigate('VerifyMember', { phone: p.phone })} />
          <Button title="Register as a new member" variant="secondary" onPress={() => navigate('Register', { phone: p.phone, countryCode: p.countryCode, email: p.email })} />
          <Button title="Change number" variant="outline" onPress={goBack} />
        </Card>
      </Screen>
    );

  return (
    <Screen title="OTP verification">
      <Text style={S.h1}>Enter verification code</Text>
      <Text style={S.body}>
        We sent a 6-digit code to <Text style={{ fontWeight: '800', color: C.text }}>{target}</Text>.{' '}
        <Text style={S.link} onPress={goBack}>
          Change
        </Text>
      </Text>
      <Notice tone="amber" text="Test mode: no SMS gateway is connected yet, so the code is generated on this device and auto-filled." />

      <TouchableOpacity activeOpacity={1} onPress={() => inputRef.current?.focus()} style={[S.row, { justifyContent: 'space-between', marginVertical: 6 }]}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ width: 46, height: 54, borderRadius: 12, borderWidth: 1.5, borderColor: error ? C.accent : code.length === i ? C.primary : C.inputBorder, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 22, fontWeight: '900', color: C.ink }}>{code[i] || ''}</Text>
          </View>
        ))}
      </TouchableOpacity>
      <TextInput
        ref={inputRef}
        value={code}
        onChangeText={(v) => { setCode(digits(v).slice(0, 6)); setError(null); }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        autoFocus
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
      />
      {error ? <Text style={{ color: C.accent, fontWeight: '700', fontSize: 12 }}>{error}</Text> : null}
      <View style={S.between}>
        <Text style={S.small}>{expiresIn > 0 ? `Code expires in ${Math.floor(expiresIn / 60)}:${`${expiresIn % 60}`.padStart(2, '0')}` : 'Code expired'}</Text>
        <TouchableOpacity disabled={resendIn > 0} onPress={sendOtp}>
          <Text style={[S.link, resendIn > 0 && { color: C.muted }]}>{resendIn > 0 ? `Resend OTP in ${resendIn}s` : 'Resend OTP'}</Text>
        </TouchableOpacity>
      </View>
      <Button title="Verify & continue" onPress={verify} loading={busy} />
    </Screen>
  );
}

// ---------------------------------------------------------------- Registration
export function RegisterScreen({ params }: { params?: any }) {
  const { navigate } = useApp();
  const [f, setF] = useState<Profile>({ ...emptyProfile(), phone: params?.phone || '', countryCode: params?.countryCode || '+91', email: params?.email || '' });
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof Profile) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const submit = () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 3) e.name = 'Enter your full name';
    const pe = phoneError(f.countryCode, f.phone);
    if (pe) e.phone = pe;
    if (!isValidEmail(f.email)) e.email = 'Enter a valid email address';
    if (!isValidISO(f.dob)) e.dob = 'Use the format YYYY-MM-DD';
    if (!f.address.trim()) e.address = 'Enter your address';
    if (!f.city.trim()) e.city = 'Enter your city';
    if (!f.state.trim()) e.state = 'Enter your state';
    if (f.countryCode === '+91' && !/^\d{6}$/.test(f.pin)) e.pin = 'Enter a 6-digit PIN code';
    if (!terms || !privacy) e.consent = 'Please accept the Terms & Conditions and Privacy Policy';
    setErrors(e);
    if (Object.keys(e).length) return;
    navigate('Otp', { purpose: 'register', channel: 'mobile', countryCode: f.countryCode, phone: digits(f.phone), registration: { ...f, phone: digits(f.phone), name: f.name.trim(), email: f.email.trim() } });
  };

  return (
    <Screen title="New member registration">
      <Text style={S.body}>Create your My Holidayz account. Your mobile number is verified by OTP; we’ll send a verification link to your email.</Text>
      <Card style={{ gap: 12 }}>
        <Field label="FULL NAME *" value={f.name} onChangeText={set('name')} autoComplete="name" error={errors.name} />
        <View style={{ gap: 6 }}>
          <Text style={S.label}>MOBILE NUMBER *</Text>
          <View style={S.row}>
            <CountryPicker value={f.countryCode} onChange={set('countryCode')} />
            <View style={{ flex: 1 }}>
              <Field value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="98XXXXXXXX" />
            </View>
          </View>
          {errors.phone ? <Text style={{ color: C.accent, fontSize: 11 }}>{errors.phone}</Text> : null}
        </View>
        <Field label="EMAIL ADDRESS *" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" error={errors.email} />
        <Field label="DATE OF BIRTH * (YYYY-MM-DD)" value={f.dob} onChangeText={set('dob')} placeholder="1990-05-21" keyboardType="numbers-and-punctuation" error={errors.dob} />
        <View style={{ gap: 6 }}>
          <Text style={S.label}>GENDER (OPTIONAL)</Text>
          <ChipRow options={['Female', 'Male', 'Other', 'Prefer not to say']} value={f.gender} onChange={set('gender')} />
        </View>
        <Field label="ADDRESS *" value={f.address} onChangeText={set('address')} error={errors.address} />
        <View style={S.row}>
          <View style={{ flex: 1 }}>
            <Field label="CITY *" value={f.city} onChangeText={set('city')} error={errors.city} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="STATE *" value={f.state} onChangeText={set('state')} error={errors.state} />
          </View>
        </View>
        <Field label="PIN CODE *" value={f.pin} onChangeText={set('pin')} keyboardType="number-pad" maxLength={6} error={errors.pin} />
        <Checkbox
          checked={terms}
          onChange={setTerms}
          label={
            <Text style={S.body}>
              I accept the{' '}
              <Text style={S.link} onPress={() => navigate('Legal', { doc: 'terms' })}>
                Terms & Conditions
              </Text>
            </Text>
          }
        />
        <Checkbox
          checked={privacy}
          onChange={setPrivacy}
          label={
            <Text style={S.body}>
              I accept the{' '}
              <Text style={S.link} onPress={() => navigate('Legal', { doc: 'privacy' })}>
                Privacy Policy
              </Text>
            </Text>
          }
        />
        {errors.consent ? <Text style={{ color: C.accent, fontSize: 12 }}>{errors.consent}</Text> : null}
        <Button title="Verify mobile & register" onPress={submit} />
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Existing member verification / link membership
export function VerifyMemberScreen({ params }: { params?: any }) {
  const { navigate, phase } = useApp();
  const [phone, setPhone] = useState<string>(params?.phone || '');
  const [mid, setMid] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<MemberRow | null>(null);

  const check = async () => {
    setError(null);
    if (last10(phone).length !== 10) return setError('Enter your registered 10-digit mobile number');
    if (mid.trim().length < 6) return setError('Enter your membership ID (e.g. MYH-PUR-5028)');
    setBusy(true);
    try {
      const m = await findMemberById(mid);
      if (!m || last10(m.phone) !== last10(phone)) {
        setError('These details don’t match our membership records. Check your membership ID and registered mobile number, or contact support.');
        return;
      }
      setFound(m);
    } catch {
      setError('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={phase === 'app' ? 'Link your membership' : 'Existing member verification'}>
      <Text style={S.body}>Already purchased a My Holidayz membership? Verify your details to link it to the app. We match your membership ID and registered mobile number with our customer records.</Text>
      {!found ? (
        <Card style={{ gap: 12 }}>
          <Field label="REGISTERED MOBILE NUMBER" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98XXXXXXXX" />
          <Field label="MEMBERSHIP ID" value={mid} onChangeText={setMid} autoCapitalize="characters" placeholder="MYH-XXX-0000" />
          {error ? <Notice tone="red" text={error} /> : null}
          <Button title="Verify membership" onPress={check} loading={busy} />
          <Button title="Contact support" variant="ghost" onPress={() => navigate('Support')} />
        </Card>
      ) : (
        <Card style={{ gap: 8 }}>
          <View style={S.between}>
            <Text style={S.h2}>Membership found</Text>
            <Badge text={cardStatus(found)} tone={statusTone(cardStatus(found))} />
          </View>
          <KV k="Member name" v={found.name} />
          <KV k="Membership ID" v={found.membership_id} />
          <KV k="Plan" v={found.plan_name} />
          <KV k="Valid from" v={fmtDate(found.start_date)} />
          <KV k="Valid until" v={fmtDate(found.end_date)} />
          <KV k="Registered mobile" v={maskPhone(found.phone)} />
          <Notice text="We’ll send an OTP to the registered mobile number to activate app access." />
          <Button title="Activate app access" onPress={() => navigate('Otp', { purpose: 'verify-member', channel: 'mobile', countryCode: '+91', phone: last10(found.phone), membershipId: found.membership_id })} />
          <Button title="Not me" variant="outline" onPress={() => setFound(null)} />
        </Card>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- Membership ID + PIN
export function PinLoginScreen() {
  const { signIn } = useApp();
  const [mid, setMid] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const m = await loginWithPin(mid, pin);
      if (!m) return setError('Invalid membership ID or PIN.');
      await signIn(await profileForMember(m), m);
    } catch {
      setError('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Membership ID & PIN">
      <Card style={{ gap: 12 }}>
        <Field label="MEMBERSHIP ID" value={mid} onChangeText={setMid} autoCapitalize="characters" placeholder="MYH-XXX-0000" />
        <Field label="4-DIGIT PIN" value={pin} onChangeText={setPin} secureTextEntry keyboardType="number-pad" maxLength={6} />
        {error ? <Notice tone="red" text={error} /> : null}
        <Button title="Sign in" onPress={go} loading={busy} />
      </Card>
      <Card style={{ gap: 8 }}>
        <Text style={S.label}>DEMO ACCOUNTS (TESTING)</Text>
        <View style={S.row}>
          <Button title="Member demo" variant="secondary" small style={{ flex: 1 }} onPress={() => { setMid('MYH-PUR-5028'); setPin('1234'); }} />
          <Button title="Admin demo" variant="outline" small style={{ flex: 1 }} onPress={() => { setMid('MYH-ADM-0001'); setPin('9999'); }} />
        </View>
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Account recovery
export function RecoveryScreen() {
  const { navigate } = useApp();
  const [mode, setMode] = useState('Forgot membership ID');
  const [phone, setPhone] = useState('');
  const [mid, setMid] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const findId = async () => {
    if (last10(phone).length !== 10) return Alert.alert('Mobile number', 'Enter your registered 10-digit mobile number.');
    setBusy(true);
    try {
      const m = await findMemberByPhone(phone);
      setResult(
        m
          ? `A membership is registered to this number: ${m.membership_id.slice(0, -2)}XX (${m.plan_name}). Log in with this mobile number using OTP.`
          : 'No membership is registered to this mobile number. If you changed your number, use “Changed my mobile number”.'
      );
    } catch {
      setResult('Could not reach the server. Check your internet connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const changedNumber = async () => {
    if (!name.trim() || mid.trim().length < 6 || last10(phone).length !== 10) return Alert.alert('Missing details', 'Enter your name, membership ID and new mobile number.');
    setBusy(true);
    try {
      const { enquiry, error } = await submitLead({
        name: name.trim(),
        phone,
        email: email.trim(),
        plan: 'Account recovery – mobile number change',
        notes: [`Membership ID: ${mid.trim().toUpperCase()}`, `New mobile: ${phone}`, `Email on record: ${email.trim()}`],
      });
      setResult(error ? `We couldn’t submit your request (${error}). Please call ${SUPPORT.phoneLabel}.` : `Recovery request ${enquiry} submitted. Our team will verify your identity and update your registered number within 2 working days.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Account recovery">
      <ChipRow options={['Forgot membership ID', 'Changed my mobile number']} value={mode} onChange={(v) => { setMode(v); setResult(null); }} />
      <Card style={{ gap: 12 }}>
        {mode === 'Forgot membership ID' ? (
          <>
            <Field label="REGISTERED MOBILE NUMBER" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <Button title="Find my membership" onPress={findId} loading={busy} />
          </>
        ) : (
          <>
            <Field label="FULL NAME" value={name} onChangeText={setName} />
            <Field label="MEMBERSHIP ID" value={mid} onChangeText={setMid} autoCapitalize="characters" />
            <Field label="EMAIL ON RECORD" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <Field label="NEW MOBILE NUMBER" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <Button title="Submit recovery request" onPress={changedNumber} loading={busy} />
          </>
        )}
        {result ? <Notice tone="green" text={result} /> : null}
      </Card>
      <Button title="Contact support" variant="outline" onPress={() => navigate('Support')} />
    </Screen>
  );
}
