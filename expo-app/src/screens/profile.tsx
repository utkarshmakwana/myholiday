import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Share, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { C, S, tierOf } from '../theme';
import { SUPPORT } from '../data/catalog';
import { Badge, Button, Card, ChipRow, Field, ICONS, KV, ListRow, Notice, Screen, Section, statusTone, Toggle } from '../components/ui';
import { CountryPicker, emptyProfile } from './auth';
import { LANG_NAMES, Lang } from '../i18n';
import { Profile } from '../lib/types';
import { APP_VERSION, BUILD_CODE, cardStatus, compareVersions, DEFAULT_APK_URL, digits, fetchAppConfig, fmtDate, isValidEmail, isValidISO, last10, submitLead, updateMember } from '../lib/api';
import { refNo, setLocal, uid } from '../lib/store';

const initials = (name?: string) =>
  (name || 'Guest')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

export function Avatar({ name, size = 56, bg = C.primary }: { name?: string; size?: number; bg?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' }}>
      <Text style={{ color: C.white, fontWeight: '900', fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- Profile tab
export function ProfileScreen() {
  const { profile, member, isAdmin, navigate, signOut, t, lang, tickets, unread } = useApp();
  const tier = tierOf(member?.tier_color);
  const confirmLogout = () =>
    Alert.alert('Log out?', 'You will need to verify your mobile number with OTP to log in again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => signOut() },
    ]);
  const openTickets = tickets.filter((x) => x.status !== 'Closed' && x.status !== 'Resolved').length;

  return (
    <Screen back={null}>
      <View style={{ backgroundColor: tier.bg, borderRadius: 22, padding: 18, gap: 12 }}>
        <View style={S.row}>
          <Avatar name={profile?.name} size={62} bg={tier.bg2} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.white, fontSize: 19, fontWeight: '900' }}>{profile?.name || 'Guest'}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>
              {profile?.countryCode} {profile?.phone}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>{profile?.email}</Text>
          </View>
        </View>
        <View style={S.between}>
          <Text style={{ color: C.white, fontWeight: '800', fontSize: 12 }}>{member ? `${member.membership_id} · ${member.plan_name}` : t('noMembership')}</Text>
          {member ? <Badge text={cardStatus(member)} tone={statusTone(cardStatus(member))} /> : null}
        </View>
      </View>

      {!member && (
        <Card style={{ gap: 8 }}>
          <Text style={S.h3}>Already a member?</Text>
          <Text style={S.body}>Link your existing My Holidayz membership to see your card, holiday balance and bookings.</Text>
          <Button title="Link existing membership" onPress={() => navigate('LinkMembership', { phone: profile?.phone })} />
        </Card>
      )}

      <Card style={{ gap: 2 }}>
        <View style={S.between}>
          <Text style={S.h2}>Personal information</Text>
          <TouchableOpacity onPress={() => navigate('EditProfile')}>
            <Text style={S.link}>Edit</Text>
          </TouchableOpacity>
        </View>
        <KV k="Full name" v={profile?.name} />
        <KV k="Mobile" v={profile ? `${profile.countryCode} ${profile.phone}` : ''} />
        <KV k="Email" v={profile?.email ? `${profile.email}${profile.emailVerified ? ' ✓' : ''}` : ''} />
        <KV k="Date of birth" v={profile?.dob ? fmtDate(profile.dob) : ''} />
        <KV k="Address" v={[profile?.address, profile?.city, profile?.state, profile?.pin].filter(Boolean).join(', ')} />
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <ListRow icon={ICONS.profile} title="Edit profile" onPress={() => navigate('EditProfile')} />
        <ListRow icon={ICONS.device} title="Change mobile number" subtitle="Verified with OTP" onPress={() => navigate('ChangeMobile')} />
        <ListRow icon={ICONS.lock} title="Security & devices" subtitle="Sessions, deactivation, delete account" onPress={() => navigate('Security')} />
        <ListRow icon={ICONS.bell} title="Notification preferences" subtitle={unread ? `${unread} unread` : undefined} onPress={() => navigate('NotificationPrefs')} />
        <ListRow icon={ICONS.globe} title={t('language')} subtitle={LANG_NAMES[lang]} onPress={() => navigate('Language')} />
        <ListRow icon={ICONS.shield} title="Privacy settings" onPress={() => navigate('PrivacySettings')} />
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <ListRow icon={ICONS.heart} title="Travel wishlist" onPress={() => navigate('Wishlist')} />
        <ListRow icon={ICONS.history} title="Recently viewed" onPress={() => navigate('RecentlyViewed')} />
        <ListRow icon={ICONS.family} title="Family members" onPress={() => navigate('Family')} />
        <ListRow icon={ICONS.pay} title="Payments & transactions" onPress={() => navigate('Payments')} />
        <ListRow icon={ICONS.support} title="Help & support" subtitle={openTickets ? `${openTickets} open ticket(s)` : 'Call, WhatsApp, tickets'} onPress={() => navigate('Support')} />
        <ListRow icon={ICONS.gift} title="Refer & earn" onPress={() => navigate('Referral')} />
        <ListRow icon={ICONS.feedback} title="Feedback & reviews" onPress={() => navigate('Feedback')} />
        <ListRow icon={ICONS.tips} title="Travel guide & tips" onPress={() => navigate('TravelGuide')} />
      </Card>

      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <ListRow icon={ICONS.update} title="App updates" subtitle={`Version ${APP_VERSION} (build ${BUILD_CODE})`} onPress={() => navigate('AppUpdates')} />
        <ListRow icon={ICONS.info} title="FAQs" onPress={() => navigate('Faq')} />
        <ListRow icon={ICONS.doc} title="Terms & conditions" onPress={() => navigate('Legal', { doc: 'terms' })} />
        <ListRow icon={ICONS.shield} title="Privacy policy" onPress={() => navigate('Legal', { doc: 'privacy' })} />
        {isAdmin && <ListRow icon={ICONS.admin} title="Admin operations" subtitle="Reservation queue & night adjustments" onPress={() => navigate('Admin')} />}
      </Card>

      <Button title={t('logout')} variant="danger" onPress={confirmLogout} />
      <Text style={[S.small, { textAlign: 'center' }]}>
        My Holidayz · {SUPPORT.address}
      </Text>
    </Screen>
  );
}

// ---------------------------------------------------------------- Edit profile
export function EditProfileScreen() {
  const { profile, member, saveProfile, setMember, goBack, notify } = useApp();
  const [f, setF] = useState<Profile>(profile || emptyProfile());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [emailCode, setEmailCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const set = (k: keyof Profile) => (v: string) => setF((x) => ({ ...x, [k]: v, ...(k === 'email' ? { emailVerified: false } : {}) }));
  const emailChanged = f.email.trim().toLowerCase() !== (profile?.email || '').toLowerCase();

  const sendEmailCode = () => {
    if (!isValidEmail(f.email)) return setErrors({ email: 'Enter a valid email address' });
    const c = Math.floor(100000 + Math.random() * 900000).toString();
    setEmailCode(c);
    Alert.alert('Verification code sent', `Test mode – no email provider is connected yet. Your code is ${c}.`);
  };
  const verifyEmail = () => {
    if (codeInput === emailCode) {
      setF((x) => ({ ...x, emailVerified: true }));
      setEmailCode(null);
      setCodeInput('');
    } else setErrors({ code: 'Incorrect code' });
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 3) e.name = 'Enter your full name';
    if (!isValidEmail(f.email)) e.email = 'Enter a valid email address';
    if (f.dob && !isValidISO(f.dob)) e.dob = 'Use the format YYYY-MM-DD';
    if (f.pin && f.countryCode === '+91' && !/^\d{6}$/.test(f.pin)) e.pin = 'Enter a 6-digit PIN code';
    if (emailChanged && !f.emailVerified) e.email = 'Verify your new email address before saving';
    setErrors(e);
    if (Object.keys(e).length) return;
    const next = { ...f, name: f.name.trim(), email: f.email.trim() };
    if (member && emailChanged) {
      try {
        await updateMember(member.membership_id, { email: next.email });
      } catch (err: any) {
        return Alert.alert('Could not update email', `${err?.message || 'Please check your internet connection'}. Your changes were not saved.`);
      }
      setMember({ ...member, email: next.email });
    }
    await saveProfile(next);
    if (member) await setLocal(`profile:${member.membership_id}`, next);
    else {
      await setLocal(`prospect:${next.phone}`, next);
      await setLocal(`prospect-email:${next.email.toLowerCase()}`, next.phone);
    }
    notify({ category: 'Membership', title: 'Profile updated', body: 'Your personal information was saved.' });
    goBack();
  };

  return (
    <Screen title="Edit profile" footer={<Button title="Save changes" onPress={save} />}>
      {member && <Notice text="Changes to the name of an official membership holder are reviewed by our team before they appear on your membership card." />}
      <Card style={{ gap: 12 }}>
        <Field label="FULL NAME" value={f.name} onChangeText={set('name')} error={errors.name} />
        <Field label="EMAIL ADDRESS" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" error={errors.email} />
        {(emailChanged || !f.emailVerified) && (
          <View style={{ gap: 8 }}>
            {f.emailVerified ? (
              <Badge text="Email verified" tone="green" />
            ) : emailCode ? (
              <View style={S.row}>
                <View style={{ flex: 1 }}>
                  <Field value={codeInput} onChangeText={setCodeInput} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} error={errors.code} />
                </View>
                <Button title="Verify" small onPress={verifyEmail} />
              </View>
            ) : (
              <Button title="Send email verification code" variant="secondary" small onPress={sendEmailCode} />
            )}
          </View>
        )}
        <Field label="DATE OF BIRTH (YYYY-MM-DD)" value={f.dob} onChangeText={set('dob')} keyboardType="numbers-and-punctuation" error={errors.dob} />
        <View style={{ gap: 6 }}>
          <Text style={S.label}>GENDER</Text>
          <ChipRow options={['Female', 'Male', 'Other', 'Prefer not to say']} value={f.gender} onChange={set('gender')} />
        </View>
        <Field label="ADDRESS" value={f.address} onChangeText={set('address')} />
        <View style={S.row}>
          <View style={{ flex: 1 }}>
            <Field label="CITY" value={f.city} onChangeText={set('city')} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="STATE" value={f.state} onChangeText={set('state')} />
          </View>
        </View>
        <Field label="PIN CODE" value={f.pin} onChangeText={set('pin')} keyboardType="number-pad" maxLength={6} error={errors.pin} />
        <Text style={S.small}>Profile photo upload will be available in the next app build. Your initials are shown in the meantime.</Text>
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Change mobile
export function ChangeMobileScreen() {
  const { navigate, profile } = useApp();
  const [cc, setCc] = useState(profile?.countryCode || '+91');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    const d = digits(phone);
    if (cc === '+91' ? !/^[6-9]\d{9}$/.test(d) : d.length < 7) return setError('Enter a valid mobile number');
    if (d === last10(profile?.phone || '')) return setError('This is already your registered number');
    navigate('Otp', { purpose: 'change-mobile', channel: 'mobile', countryCode: cc, phone: d });
  };
  return (
    <Screen title="Change mobile number">
      <Text style={S.body}>
        Your current registered number is {profile?.countryCode} {profile?.phone}. We’ll send an OTP to the new number to verify it.
      </Text>
      <Card style={{ gap: 12 }}>
        <Text style={S.label}>NEW MOBILE NUMBER</Text>
        <View style={S.row}>
          <CountryPicker value={cc} onChange={setCc} />
          <View style={{ flex: 1 }}>
            <Field value={phone} onChangeText={(v) => { setPhone(v); setError(null); }} keyboardType="phone-pad" placeholder="98XXXXXXXX" error={error} />
          </View>
        </View>
        <Button title="Send OTP to new number" onPress={go} />
      </Card>
    </Screen>
  );
}

// ---------------------------------------------------------------- Security & devices
export function SecurityScreen() {
  const { sessions, revokeSession, signOut, navigate, saveRequest, requests, notify, member, profile } = useApp();
  const accountRequests = requests.filter((r) => r.kind === 'Account Deactivation' || r.kind === 'Account Deletion');

  const request = (kind: 'Account Deactivation' | 'Account Deletion') => {
    const deletion = kind === 'Account Deletion';
    Alert.alert(
      deletion ? 'Request account deletion?' : 'Request account deactivation?',
      deletion
        ? 'Your app account and personal data will be deleted after verification. Membership, booking and payment records are retained as required by law and your membership agreement. Active bookings must be completed or cancelled first.'
        : 'Your app access will be paused. Your membership stays active and you can reactivate by contacting support.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit request',
          style: 'destructive',
          onPress: async () => {
            const number = refNo('MYH-REQ');
            const { error } = await submitLead({ name: profile?.name || 'App user', phone: `${profile?.countryCode} ${profile?.phone}`, email: profile?.email || '', plan: kind, notes: [`Request ${number}`, `Membership: ${member?.membership_id || 'none'}`] });
            if (error) return Alert.alert('Request not sent', `${error}. Please try again or call ${SUPPORT.phoneLabel}.`);
            saveRequest({ id: uid(), number, kind, details: `${kind} requested from the app by ${profile?.name} (${member?.membership_id || profile?.phone})`, status: 'Submitted', createdAt: new Date().toISOString() });
            notify({ category: 'Membership', title: `${kind} request received`, body: `Request ${number}. Our team will contact you to verify and complete it.` });
            Alert.alert('Request submitted', `Reference ${number}. Our team will contact you within 2 working days.`);
          },
        },
      ]
    );
  };

  return (
    <Screen title="Security & devices">
      <Section title="Active sessions & devices">
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {sessions.map((s) => (
            <ListRow
              key={s.id}
              icon={ICONS.device}
              title={s.device}
              subtitle={`${s.platform} · signed in ${fmtDate(s.signedInAt.slice(0, 10))}`}
              right={s.current ? <Badge text="This device" tone="green" /> : <Button title="Sign out" small variant="danger" onPress={() => revokeSession(s.id)} />}
            />
          ))}
        </Card>
        <Text style={S.small}>Sessions are tied to your verified mobile number. Signing out of other devices requires them to verify with OTP again.</Text>
      </Section>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <ListRow icon={ICONS.device} title="Change registered mobile number" onPress={() => navigate('ChangeMobile')} />
        <ListRow icon={ICONS.logout} title="Log out of this device" onPress={() => signOut()} />
      </Card>
      <Section title="Account">
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          <ListRow icon="⏸️" title="Request account deactivation" onPress={() => request('Account Deactivation')} />
          <ListRow icon="🗑️" title="Request account deletion" subtitle="Subject to legal retention requirements" danger onPress={() => request('Account Deletion')} />
        </Card>
      </Section>
      {accountRequests.map((r) => (
        <Card key={r.id} style={S.between}>
          <View style={{ flex: 1 }}>
            <Text style={S.h3}>{r.kind}</Text>
            <Text style={S.small}>
              {r.number} · {fmtDate(r.createdAt.slice(0, 10))}
            </Text>
          </View>
          <Badge text={r.status} tone={statusTone(r.status)} />
        </Card>
      ))}
    </Screen>
  );
}

// ---------------------------------------------------------------- Notification preferences
export function NotificationPrefsScreen() {
  const { prefs, setPrefs } = useApp();
  const rows: { key: keyof typeof prefs.notif; title: string; sub: string }[] = [
    { key: 'Booking', title: 'Booking updates', sub: 'Request received, availability, confirmation, check-in reminders' },
    { key: 'Membership', title: 'Membership reminders', sub: 'Expiry, renewal, entitlement and profile changes' },
    { key: 'Payment', title: 'Payments', sub: 'Pending payments, receipts and refunds' },
    { key: 'Offer', title: 'Holiday offers', sub: 'Member offers and seasonal packages' },
    { key: 'Announcement', title: 'Announcements', sub: 'New destinations, resort updates and company news' },
  ];
  return (
    <Screen title="Notification preferences">
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {rows.map((r) => (
          <ListRow key={r.key} title={r.title} subtitle={r.sub} right={<Toggle value={prefs.notif[r.key]} onChange={(v) => setPrefs({ ...prefs, notif: { ...prefs.notif, [r.key]: v } })} />} />
        ))}
      </Card>
      <Notice text="In-app notifications are live. Push notifications to your phone’s lock screen (Firebase Cloud Messaging) will be enabled in the next app build." />
    </Screen>
  );
}

// ---------------------------------------------------------------- Language
export function LanguageScreen() {
  const { prefs, setPrefs } = useApp();
  return (
    <Screen title="Language">
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        {(Object.keys(LANG_NAMES) as Lang[]).map((l) => (
          <ListRow key={l} title={LANG_NAMES[l]} onPress={() => setPrefs({ ...prefs, language: l })} right={prefs.language === l ? <Text style={{ color: C.primary, fontWeight: '900', fontSize: 18 }}>✓</Text> : <View />} />
        ))}
      </Card>
      <Text style={S.small}>Navigation and main headings are translated. More screens will be translated in upcoming updates.</Text>
    </Screen>
  );
}

// ---------------------------------------------------------------- Privacy settings
export function PrivacySettingsScreen() {
  const { prefs, setPrefs, profile, member, saveRequest, notify } = useApp();
  const requestData = () => {
    const number = refNo('MYH-REQ');
    saveRequest({ id: uid(), number, kind: 'Document Request', details: 'Copy of personal data held by My Holidayz', status: 'Submitted', createdAt: new Date().toISOString() });
    notify({ category: 'Membership', title: 'Data copy requested', body: `Request ${number}. We’ll email a copy of your data to ${profile?.email}.` });
    Alert.alert('Request submitted', `We’ll email a copy of your personal data to ${profile?.email} (ref ${number}).`);
  };
  return (
    <Screen title="Privacy settings">
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <ListRow title="Marketing communication" subtitle="Receive offers by SMS, email and WhatsApp" right={<Toggle value={prefs.marketingConsent} onChange={(v) => setPrefs({ ...prefs, marketingConsent: v })} />} />
        <ListRow title="Share anonymous usage data" subtitle="Helps us improve the app" right={<Toggle value={prefs.shareUsageData} onChange={(v) => setPrefs({ ...prefs, shareUsageData: v })} />} />
        {member && <ListRow title="Show photo on membership card" right={<Toggle value={prefs.showPhotoOnCard} onChange={(v) => setPrefs({ ...prefs, showPhotoOnCard: v })} />} />}
      </Card>
      <Card style={{ gap: 0, paddingVertical: 4 }}>
        <ListRow icon={ICONS.download} title="Request a copy of my data" onPress={requestData} />
      </Card>
      <Text style={S.small}>Your membership QR code contains only a temporary token – never your name, phone or address.</Text>
    </Screen>
  );
}

// ---------------------------------------------------------------- Referral
export function ReferralScreen() {
  const { member, profile, referrals, saveReferral, notify } = useApp();
  const code = `MHZ${(member?.membership_id || profile?.phone || '0000').replace(/\W/g, '').slice(-4)}${(profile?.name || 'X').replace(/\W/g, '').slice(0, 3).toUpperCase()}`;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const credited = referrals.filter((r) => r.status === 'Reward Credited').length;

  const invite = () =>
    Share.share({
      message: `I’m a My Holidayz member and love it! Use my referral code ${code} when you speak to their team about a holiday membership. Call ${SUPPORT.phoneLabel} or visit myholidayz.in`,
    });

  const add = async () => {
    if (name.trim().length < 2 || last10(phone).length !== 10) return Alert.alert('Missing details', 'Enter your friend’s name and 10-digit mobile number.');
    const r = { id: uid(), name: name.trim(), phone: last10(phone), status: 'Invited' as const, createdAt: new Date().toISOString() };
    const { error } = await submitLead({ name: r.name, phone: r.phone, email: '', plan: 'Referral lead', notes: [`Referred by ${profile?.name} (${member?.membership_id || profile?.phone})`, `Referral code ${code}`] });
    if (error) return Alert.alert('Referral not sent', `${error}. Please try again.`);
    saveReferral(r);
    notify({ category: 'Offer', title: 'Referral submitted', body: `Thanks for referring ${r.name}! We’ll keep you posted.` });
    setName('');
    setPhone('');
  };

  return (
    <Screen title="Refer & earn">
      <Card style={{ alignItems: 'center', gap: 8, backgroundColor: C.primarySoft, borderColor: C.primaryBorder }}>
        <Text style={S.label}>YOUR REFERRAL CODE</Text>
        <Text style={{ fontSize: 28, fontWeight: '900', color: C.primaryDark, letterSpacing: 2 }}>{code}</Text>
        <Text style={[S.body, { textAlign: 'center' }]}>Earn 2 bonus holiday nights when a friend you refer buys a membership (credited after their 15-day look-in period).</Text>
        <Button title="Invite friends" icon={ICONS.share} onPress={invite} style={{ alignSelf: 'stretch' }} />
      </Card>
      <View style={S.row}>
        <Card style={{ flex: 1, alignItems: 'center' }}>
          <Text style={S.h1}>{referrals.length}</Text>
          <Text style={S.small}>Referred</Text>
        </Card>
        <Card style={{ flex: 1, alignItems: 'center' }}>
          <Text style={S.h1}>{credited * 2}</Text>
          <Text style={S.small}>Bonus nights earned</Text>
        </Card>
      </View>
      <Section title="Refer someone directly">
        <Card style={{ gap: 10 }}>
          <Field label="FRIEND’S NAME" value={name} onChangeText={setName} />
          <Field label="FRIEND’S MOBILE" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Text style={S.small}>Please make sure your friend is happy to be contacted by our team.</Text>
          <Button title="Submit referral" onPress={add} />
        </Card>
      </Section>
      <Section title="Referral tracking">
        {referrals.length === 0 ? (
          <Text style={S.body}>No referrals yet.</Text>
        ) : (
          referrals.map((r) => (
            <Card key={r.id} style={S.between}>
              <View>
                <Text style={S.h3}>{r.name}</Text>
                <Text style={S.small}>
                  {r.phone.slice(0, 2)}XXXXXX{r.phone.slice(-2)} · {fmtDate(r.createdAt.slice(0, 10))}
                </Text>
              </View>
              <Badge text={r.status} tone={statusTone(r.status)} />
            </Card>
          ))
        )}
      </Section>
    </Screen>
  );
}

// ---------------------------------------------------------------- App updates (live OTA config + GitHub release)
export function AppUpdatesScreen() {
  const { appConfig, setAppConfig } = useApp();
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [newBuild, setNewBuild] = useState(false);
  const [apkUrl, setApkUrl] = useState(appConfig?.apkUrl || DEFAULT_APK_URL);

  const check = async (manual: boolean) => {
    setChecking(true);
    let found = false;
    try {
      const cfg = await fetchAppConfig();
      if (cfg) {
        setAppConfig(cfg);
        setApkUrl(cfg.apkUrl);
        if (compareVersions(cfg.latestVersion, APP_VERSION) > 0) found = true;
      }
      const res = await fetch('https://api.github.com/repos/utkarshmakwana/myholiday/releases/tags/latest-expo-apk');
      if (res.ok) {
        const release = await res.json();
        const asset = (release.assets || []).find((a: { name: string }) => a.name === 'MyHoliday-App.apk');
        if (asset?.browser_download_url) setApkUrl(asset.browser_download_url);
      }
      setNewBuild(found);
      setCheckedAt(new Date().toLocaleTimeString());
      if (manual) Alert.alert(found ? 'Update available' : 'You’re up to date', found ? 'A newer version of the app is ready to install.' : `You are running the latest version (v${APP_VERSION}).`);
    } catch {
      if (manual) Alert.alert('Offline', 'Could not reach the update server. Please check your internet connection.');
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    check(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen title="App updates">
      <Card style={{ gap: 4 }}>
        <View style={S.between}>
          <Text style={S.h2}>My Holidayz app</Text>
          {checking ? <ActivityIndicator color={C.primary} /> : <Badge text={newBuild ? 'Update available' : 'Up to date'} tone={newBuild ? 'amber' : 'green'} />}
        </View>
        <KV k="Installed version" v={`v${APP_VERSION} (build ${BUILD_CODE})`} />
        <KV k="Latest version" v={appConfig ? `v${appConfig.latestVersion} (OTA #${appConfig.otaRevision})` : '—'} />
        {appConfig?.minVersion ? <KV k="Minimum supported" v={`v${appConfig.minVersion}`} /> : null}
        <KV k="Last checked" v={checkedAt || '—'} />
        {appConfig?.releaseNotes ? <Text style={[S.body, { marginTop: 6 }]}>What’s new: {appConfig.releaseNotes}</Text> : null}
      </Card>
      <Button title="Check for updates" onPress={() => check(true)} loading={checking} />
      <Button title="Download latest APK" variant="secondary" icon={ICONS.download} onPress={() => Linking.openURL(apkUrl)} />
    </Screen>
  );
}

// ---------------------------------------------------------------- Legal
const TERMS = [
  ['Membership', 'Your membership is governed by the membership agreement you signed with My Holidayz. In case of any conflict, the membership agreement prevails over these app terms.'],
  ['Bookings', 'Booking requests submitted through the app are subject to availability and confirmation by the My Holidayz reservation desk. A booking is confirmed only when its status shows “Confirmed” and a voucher is issued.'],
  ['Entitlements', 'Holiday night balances shown in the app are maintained by My Holidayz as per your membership agreement. Estimates of charges shown in the app are indicative; final charges are confirmed by the reservation desk.'],
  ['Payments', 'Additional charges, renewals and upgrades are payable as communicated by My Holidayz. Refunds are processed as per the applicable cancellation and refund policy.'],
  ['Account', 'You are responsible for keeping access to your registered mobile number secure. Notify us immediately if you lose access to your number.'],
  ['Look-in guarantee', 'New memberships carry a 15-day look-in guarantee as described in your membership agreement.'],
];
const PRIVACY = [
  ['What we collect', 'Name, mobile number, email, date of birth, address, membership details, booking history, family member details you add, and support requests.'],
  ['How we use it', 'To verify your identity, manage your membership and entitlements, process booking requests, provide support and – only with your consent – send offers.'],
  ['QR verification', 'Your membership QR code contains a temporary random token, not your personal data. Authorised staff verify it against our systems.'],
  ['Sharing', 'We share booking details with partner resorts only to fulfil your holidays. We never sell your personal data.'],
  ['Storage & security', 'Data is stored on secure cloud infrastructure. Some preferences are stored on your device.'],
  ['Your rights', 'You can access, correct or request deletion of your data from Profile › Privacy settings and Security & devices, subject to legal retention requirements.'],
  ['Contact', `Email ${SUPPORT.email} or call ${SUPPORT.phoneLabel}.`],
];

export function LegalScreen({ params }: { params?: any }) {
  const terms = params?.doc !== 'privacy';
  const rows = terms ? TERMS : PRIVACY;
  return (
    <Screen title={terms ? 'Terms & conditions' : 'Privacy policy'}>
      {rows.map(([h, b]) => (
        <Card key={h} style={{ gap: 4 }}>
          <Text style={S.h3}>{h}</Text>
          <Text style={S.body}>{b}</Text>
        </Card>
      ))}
      <Text style={S.small}>Summary for the app. The full legal text is available on request from {SUPPORT.email}.</Text>
    </Screen>
  );
}
