import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  StatusBar,
  Image,
  Platform,
  Linking
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, MemberRow } from './src/lib/supabase';
import {
  EXPO_PLANS,
  EXPO_AFFILIATED_BRANDS,
  EXPO_ITINERARIES
} from './src/data/appData';

const MYHOLIDAY_LOGO = require('./assets/myholiday-logo.png');
const CURRENT_APP_VERSION = '1.0.3';
const CURRENT_BUILD_CODE = 4;
const DEFAULT_APK_URL = 'https://github.com/utkarshmakwana/myholiday/releases/download/latest-expo-apk/MyHoliday-App.apk';

type MainTab = 'member' | 'itinerary' | 'plans' | 'brands' | 'profile';

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <MainApp />
    </SafeAreaProvider>
  );
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<MainTab>('member');

  // Live OTA State
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('1,000+ Resorts · 195 Countries');
  const [latestRemoteVersion, setLatestRemoteVersion] = useState<string>(CURRENT_APP_VERSION);
  const [otaRevision, setOtaRevision] = useState<number>(1);
  const [otaReleaseNotes, setOtaReleaseNotes] = useState<string>(
    'Clean mobile header & footer, Profile tab with Live OTA Update & App Updater.'
  );
  const [otaApkUrl, setOtaApkUrl] = useState<string>(DEFAULT_APK_URL);
  const [otaUpdateAvailable, setOtaUpdateAvailable] = useState<boolean>(false);
  const [isCheckingOta, setIsCheckingOta] = useState<boolean>(false);
  const [lastOtaChecked, setLastOtaChecked] = useState<string>('Just now');

  // Auth & Member State
  const [loginMode, setLoginMode] = useState<'otp' | 'pin'>('otp');
  const [mobile, setMobile] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpRoleHint, setOtpRoleHint] = useState<'member' | 'admin'>('member');
  const [otpBanner, setOtpBanner] = useState<string | null>(null);

  const [memberIdInput, setMemberIdInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [member, setMember] = useState<MemberRow | null>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [memberSubTab, setMemberSubTab] = useState<'card' | 'bookings' | 'ledger' | 'admin'>('card');

  // Itinerary & Date Concierge State
  const [selectedDestId, setSelectedDestId] = useState(EXPO_ITINERARIES[0].id);
  const [travelerType, setTravelerType] = useState<'Family' | 'Bachelors' | 'Couple'>('Family');
  const [checkInDate, setCheckInDate] = useState('2026-12-20');
  const [checkOutDate, setCheckOutDate] = useState('2026-12-24');
  const [reqName, setReqName] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqSubmittedRef, setReqSubmittedRef] = useState<string | null>(null);

  const checkLiveOtaUpdate = async (manualTrigger = false) => {
    setIsCheckingOta(true);
    let foundNewApk = false;

    try {
      // 1. Sync Live OTA Config & Announcements from Supabase
      const { data: otaData } = await supabase
        .from('app_ota_config')
        .select('*')
        .eq('id', 'android-prod')
        .single();

      if (otaData) {
        if (otaData.announcement) setLiveAnnouncement(otaData.announcement);
        if (otaData.latest_version) setLatestRemoteVersion(otaData.latest_version);
        if (otaData.ota_revision) setOtaRevision(otaData.ota_revision);
        if (otaData.release_notes) setOtaReleaseNotes(otaData.release_notes);
        if (otaData.apk_url) setOtaApkUrl(otaData.apk_url);
        if (otaData.latest_version && otaData.latest_version !== CURRENT_APP_VERSION) {
          foundNewApk = true;
        }
      }

      // 2. Check GitHub Release for newer APK build
      const res = await fetch('https://api.github.com/repos/utkarshmakwana/myholiday/releases/tags/latest-expo-apk');
      if (res.ok) {
        const release = await res.json();
        const apkAsset = (release.assets || []).find((a: any) => a.name === 'MyHoliday-App.apk');
        if (apkAsset?.browser_download_url) {
          setOtaApkUrl(apkAsset.browser_download_url);
        }
        const lastSeen = await AsyncStorage.getItem('myholiday_apk_updated_at');
        if (apkAsset?.updated_at && lastSeen && lastSeen !== apkAsset.updated_at) {
          foundNewApk = true;
        } else if (apkAsset?.updated_at && !lastSeen) {
          await AsyncStorage.setItem('myholiday_apk_updated_at', apkAsset.updated_at);
        }
      }

      setOtaUpdateAvailable(foundNewApk);
      setLastOtaChecked(new Date().toLocaleTimeString());

      if (manualTrigger) {
        if (foundNewApk) {
          Alert.alert(
            'OTA Update Available',
            `Version ${latestRemoteVersion} is ready to install.`,
            [
              { text: 'Later', style: 'cancel' },
              { text: 'Update App Now', onPress: () => Linking.openURL(otaApkUrl) }
            ]
          );
        } else {
          Alert.alert('App is Up to Date', `Live OTA Revision #${otaRevision} synced. You are running v${CURRENT_APP_VERSION}.`);
        }
      }
    } catch {
      if (manualTrigger) {
        Alert.alert('Offline', 'Could not reach OTA server. Please check your internet connection.');
      }
    } finally {
      setIsCheckingOta(false);
    }
  };

  useEffect(() => {
    AsyncStorage.getItem('myholiday_member_id').then((savedId) => {
      if (savedId) loadMemberById(savedId);
    });
    checkLiveOtaUpdate(false);
  }, []);

  const loadMemberById = async (mId: string) => {
    const { data } = await supabase
      .from('members')
      .select('*')
      .eq('membership_id', mId)
      .single();
    if (data) {
      const m = data as MemberRow;
      setMember(m);
      loadMemberActivity(m);
    }
  };

  const loadMemberActivity = async (m: MemberRow) => {
    const bkQuery = m.role === 'admin'
      ? supabase.from('bookings').select('*').order('created_at', { ascending: false })
      : supabase.from('bookings').select('*').eq('member_id', m.membership_id).order('created_at', { ascending: false });

    const { data: bk } = await bkQuery;
    if (bk) setBookings(bk);

    const { data: ld } = await supabase
      .from('entitlement_ledger')
      .select('*')
      .eq('member_id', m.membership_id)
      .order('created_at', { ascending: false });
    if (ld) setLedger(ld);
  };

  const handleSendTestOtp = (customPhone?: string, hint: 'member' | 'admin' = 'member') => {
    const target = (customPhone ?? mobile).trim();
    const digits = target.replace(/\D/g, '');
    if (digits.length < 10) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit mobile number.');
      return;
    }

    const randomOtp = Math.floor(100000 + Math.random() * 900000).toString();
    setOtpRoleHint(hint);
    setGeneratedOtp(randomOtp);
    setOtpInput('');
    setOtpBanner('Sending random test OTP...');

    setTimeout(() => {
      setOtpInput(randomOtp);
      setOtpBanner(`Auto-filled Random Test OTP: ${randomOtp} (Testing Mode)`);
    }, 350);
  };

  const handleVerifyOtp = async () => {
    if (!generatedOtp || otpInput.trim() !== generatedOtp) {
      Alert.alert('OTP Required', 'Tap "Send Test OTP" first and verify the 6-digit code.');
      return;
    }

    setAuthLoading(true);
    const digits = mobile.replace(/\D/g, '').slice(-10);

    if (otpRoleHint === 'admin') {
      const { data: adminData } = await supabase
        .from('members')
        .select('*')
        .eq('membership_id', 'MYH-ADM-0001')
        .single();
      setAuthLoading(false);
      if (adminData) {
        const m = adminData as MemberRow;
        await AsyncStorage.setItem('myholiday_member_id', m.membership_id);
        setMember(m);
        setMemberSubTab('admin');
        loadMemberActivity(m);
        return;
      }
    }

    const { data: allMembers } = await supabase.from('members').select('*');
    const matched = (allMembers as MemberRow[] | null)?.find(
      (m) => m.phone.replace(/\D/g, '').slice(-10) === digits && m.role === 'member'
    );

    if (matched) {
      setAuthLoading(false);
      await AsyncStorage.setItem('myholiday_member_id', matched.membership_id);
      setMember(matched);
      setMemberSubTab('card');
      loadMemberActivity(matched);
      return;
    }

    const newId = `MYH-TST-${digits.slice(-4)}`;
    const { data: created } = await supabase
      .from('members')
      .upsert(
        {
          membership_id: newId,
          name: `Test Member (${digits.slice(-4)})`,
          email: `member.${digits.slice(-4)}@myholidayz.in`,
          phone: `+91 ${digits}`,
          pin: '1234',
          role: 'member',
          plan_id: 'plan-purple-5yr',
          plan_name: 'Purple Membership (5 Years)',
          tier_color: 'purple',
          status: 'Active',
          annual_nights: 7,
          used_nights_this_year: 0,
          remaining_nights: 7
        },
        { onConflict: 'membership_id' }
      )
      .select('*')
      .single();

    setAuthLoading(false);
    if (created) {
      const m = created as MemberRow;
      await AsyncStorage.setItem('myholiday_member_id', m.membership_id);
      setMember(m);
      setMemberSubTab('card');
      loadMemberActivity(m);
    }
  };

  const handlePinLogin = async () => {
    setAuthLoading(true);
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .eq('membership_id', memberIdInput.trim().toUpperCase())
      .eq('pin', pinInput.trim())
      .single();
    setAuthLoading(false);

    if (error || !data) {
      Alert.alert('Login Failed', 'Invalid Membership ID or PIN. Try MYH-PUR-5028 / 1234.');
      return;
    }
    const m = data as MemberRow;
    await AsyncStorage.setItem('myholiday_member_id', m.membership_id);
    setMember(m);
    setMemberSubTab(m.role === 'admin' ? 'admin' : 'card');
    loadMemberActivity(m);
  };

  const handleLogout = async () => {
    await AsyncStorage.removeItem('myholiday_member_id');
    setMember(null);
    setBookings([]);
    setLedger([]);
    setGeneratedOtp(null);
    setOtpInput('');
    setOtpBanner(null);
  };

  const handleAdminConfirm = async (bookingId: string) => {
    const voucher = `MYH-VOU-${Math.floor(10000 + Math.random() * 90000)}`;
    await supabase.from('bookings').update({ status: 'Confirmed', voucher_number: voucher }).eq('id', bookingId);
    if (member) loadMemberActivity(member);
    Alert.alert('Voucher Issued', `Confirmed with Voucher #${voucher}`);
  };

  const handleAdminAdjustNight = async (delta: number) => {
    if (!member) return;
    const nextBal = Math.max(0, member.remaining_nights + delta);
    await supabase.from('members').update({ remaining_nights: nextBal }).eq('membership_id', member.membership_id);
    await supabase.from('entitlement_ledger').insert({
      member_id: member.membership_id,
      type: 'Admin Adjustment',
      nights: delta,
      balance_after: nextBal,
      reference_id: `ADJ-${Math.floor(100 + Math.random() * 900)}`,
      description: 'Admin adjustment via MyHoliday Expo App'
    });
    loadMemberById(member.membership_id);
  };

  const handleShareItineraryDates = async () => {
    if (!reqName.trim() || !reqPhone.trim()) {
      Alert.alert('Missing Details', 'Please enter your name and mobile number.');
      return;
    }
    const guide = EXPO_ITINERARIES.find((d) => d.id === selectedDestId) || EXPO_ITINERARIES[0];
    const refNo = `MYH-ITN-${Math.floor(1000 + Math.random() * 9000)}`;
    await supabase.from('leads').insert({
      enquiry_number: refNo,
      name: reqName.trim(),
      phone: reqPhone.trim(),
      email: reqEmail.trim() || 'enquiry@myholidayz.in',
      city: guide.destination,
      interested_plan: `Property List Request (${travelerType})`,
      preferred_destination: guide.destination,
      source: 'MyHoliday Expo Android App',
      notes: [`Dates: ${checkInDate} to ${checkOutDate}`, `Traveler: ${travelerType}`]
    });
    setReqSubmittedRef(refNo);
  };

  const activeGuide = EXPO_ITINERARIES.find((d) => d.id === selectedDestId) || EXPO_ITINERARIES[0];

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="light-content" />

      {/* Native Top SafeAreaView for Android Status Bar / Notch */}
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#15803D' }}>
        <View style={styles.topStrip}>
          <Text style={styles.topStripText} numberOfLines={1}>
            +91 73533 33701 · {liveAnnouncement}
          </Text>
        </View>
      </SafeAreaView>

      <View style={styles.mainHeader}>
        <Image source={MYHOLIDAY_LOGO} style={styles.headerLogoImg} resizeMode="contain" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            onPress={() => checkLiveOtaUpdate(true)}
            disabled={isCheckingOta}
            style={styles.updateHeaderPill}
          >
            <Text style={styles.updateHeaderText}>
              {isCheckingOta ? 'Checking...' : otaUpdateAvailable ? 'Update Now' : `Update (v${CURRENT_APP_VERSION})`}
            </Text>
          </TouchableOpacity>
          {member && (
            <TouchableOpacity onPress={handleLogout} style={styles.logoutPill}>
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Main Content */}
      <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 28 }}>
        {activeTab === 'member' && (
          <View style={styles.section}>
            {!member ? (
              <View style={styles.card}>
                <View style={styles.loginLogoWrap}>
                  <Image source={MYHOLIDAY_LOGO} style={styles.loginLogoImg} resizeMode="contain" />
                </View>
                <Text style={[styles.cardHeading, { textAlign: 'center' }]}>Member & Admin Login</Text>
                <Text style={styles.muted}>
                  Sign in with Mobile OTP (auto-filled random test OTP) or Membership ID & PIN.
                </Text>

                {/* Mode Switch */}
                <View style={styles.segmentRow}>
                  <TouchableOpacity
                    onPress={() => setLoginMode('otp')}
                    style={[styles.segmentBtn, loginMode === 'otp' && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, loginMode === 'otp' && styles.segmentTextActive]}>
                      Mobile OTP (Test)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setLoginMode('pin')}
                    style={[styles.segmentBtn, loginMode === 'pin' && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, loginMode === 'pin' && styles.segmentTextActive]}>
                      Member ID & PIN
                    </Text>
                  </TouchableOpacity>
                </View>

                {loginMode === 'otp' ? (
                  <View style={{ gap: 12 }}>
                    <Text style={styles.label}>MOBILE NUMBER</Text>
                    <View style={styles.rowGap}>
                      <TextInput
                        value={mobile}
                        onChangeText={setMobile}
                        placeholder="e.g. 9820012345"
                        placeholderTextColor="#6B7280"
                        keyboardType="phone-pad"
                        style={[styles.input, { flex: 1 }]}
                      />
                      <TouchableOpacity
                        onPress={() => handleSendTestOtp(undefined, 'member')}
                        style={styles.otpSendBtn}
                      >
                        <Text style={styles.otpSendText}>
                          {generatedOtp ? 'Resend' : 'Send Test OTP'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {otpBanner && (
                      <View style={styles.otpBanner}>
                        <Text style={styles.otpBannerText}>{otpBanner}</Text>
                      </View>
                    )}

                    <Text style={styles.label}>6-DIGIT OTP (AUTO-FILLED)</Text>
                    <TextInput
                      value={otpInput}
                      onChangeText={setOtpInput}
                      placeholder="Tap Send Test OTP"
                      placeholderTextColor="#6B7280"
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[styles.input, styles.otpInput]}
                    />

                    <TouchableOpacity
                      onPress={handleVerifyOtp}
                      disabled={authLoading}
                      style={styles.primaryBtn}
                    >
                      {authLoading ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Verify OTP & Sign In</Text>
                      )}
                    </TouchableOpacity>

                    <Text style={styles.demoHeading}>ONE-TAP TEST OTP DEMO</Text>
                    <View style={styles.rowGap}>
                      <TouchableOpacity
                        onPress={() => {
                          setMobile('7353333701');
                          handleSendTestOtp('7353333701', 'member');
                        }}
                        style={[styles.demoBtn, { backgroundColor: '#F3E8FF', borderColor: '#D8B4FE' }]}
                      >
                        <Text style={{ color: '#6B21A8', fontWeight: '700', fontSize: 12 }}>Member OTP Demo</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          setMobile('7353333701');
                          handleSendTestOtp('7353333701', 'admin');
                        }}
                        style={[styles.demoBtn, { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' }]}
                      >
                        <Text style={{ color: '#92400E', fontWeight: '700', fontSize: 12 }}>Admin OTP Demo</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 12 }}>
                    <Text style={styles.label}>MEMBERSHIP ID</Text>
                    <TextInput
                      value={memberIdInput}
                      onChangeText={setMemberIdInput}
                      placeholder="MYH-PUR-5028"
                      placeholderTextColor="#6B7280"
                      autoCapitalize="characters"
                      style={styles.input}
                    />
                    <Text style={styles.label}>4-DIGIT PIN</Text>
                    <TextInput
                      value={pinInput}
                      onChangeText={setPinInput}
                      placeholder="1234"
                      placeholderTextColor="#6B7280"
                      secureTextEntry
                      keyboardType="number-pad"
                      style={styles.input}
                    />
                    <TouchableOpacity onPress={handlePinLogin} style={styles.primaryBtn}>
                      <Text style={styles.primaryBtnText}>Sign In with PIN</Text>
                    </TouchableOpacity>
                    <View style={styles.rowGap}>
                      <TouchableOpacity
                        onPress={() => {
                          setMemberIdInput('MYH-PUR-5028');
                          setPinInput('1234');
                        }}
                        style={[styles.demoBtn, { backgroundColor: '#F3E8FF', borderColor: '#D8B4FE' }]}
                      >
                        <Text style={{ color: '#6B21A8', fontWeight: '700', fontSize: 12 }}>Member Demo</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          setMemberIdInput('MYH-ADM-0001');
                          setPinInput('9999');
                        }}
                        style={[styles.demoBtn, { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' }]}
                      >
                        <Text style={{ color: '#92400E', fontWeight: '700', fontSize: 12 }}>Admin Demo</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            ) : (
              <View style={{ gap: 14 }}>
                {/* Member Sub-Tabs */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {(['card', 'bookings', 'ledger'] as const).map((t) => (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setMemberSubTab(t)}
                      style={[styles.pillBtn, memberSubTab === t && styles.pillBtnActive]}
                    >
                      <Text style={[styles.pillText, memberSubTab === t && styles.pillTextActive]}>
                        {t === 'card' ? 'Digital Card' : t === 'bookings' ? `Bookings (${bookings.length})` : 'Nights Ledger'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  {member.role === 'admin' && (
                    <TouchableOpacity
                      onPress={() => setMemberSubTab('admin')}
                      style={[styles.pillBtn, memberSubTab === 'admin' && { backgroundColor: '#0F172A' }]}
                    >
                      <Text style={[styles.pillText, memberSubTab === 'admin' && { color: '#fff' }]}>
                        Admin Operations
                      </Text>
                    </TouchableOpacity>
                  )}
                </ScrollView>

                {memberSubTab === 'card' && (
                  <View
                    style={[
                      styles.memberCard,
                      { backgroundColor: member.tier_color === 'red' ? '#991B1B' : '#4C1D95' }
                    ]}
                  >
                    <View style={styles.memberCardTop}>
                      <View style={styles.cardLogoBadge}>
                        <Image source={MYHOLIDAY_LOGO} style={styles.cardLogoImg} resizeMode="contain" />
                      </View>
                      <View style={styles.tierBadge}>
                        <Text style={styles.tierBadgeText}>
                          {member.tier_color === 'red' ? 'RED PRIVILEGE' : 'PURPLE ELITE'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.cardLabel}>MEMBERSHIP NUMBER</Text>
                    <Text style={styles.cardNumber}>{member.membership_id}</Text>

                    <View style={styles.cardRow}>
                      <View>
                        <Text style={styles.cardLabel}>CARDHOLDER</Text>
                        <Text style={styles.cardValue}>{member.name}</Text>
                      </View>
                      <View>
                        <Text style={styles.cardLabel}>PLAN</Text>
                        <Text style={styles.cardValue}>{member.plan_name}</Text>
                      </View>
                    </View>

                    <View style={styles.cardFooter}>
                      <View>
                        <Text style={styles.cardLabel}>VALID THRU</Text>
                        <Text style={styles.cardValue}>{member.end_date}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.cardLabel}>AVAILABLE NIGHTS</Text>
                        <Text style={[styles.cardValue, { color: '#4ade80', fontSize: 16 }]}>
                          {member.remaining_nights} / {member.annual_nights} Nights
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {memberSubTab === 'bookings' && (
                  <View style={{ gap: 10 }}>
                    {bookings.map((b) => (
                      <View key={b.id} style={styles.card}>
                        <Text style={styles.refText}>{b.reference_number} · {b.status}</Text>
                        <Text style={styles.itemTitle}>{b.resort_name}</Text>
                        <Text style={styles.muted}>{b.check_in} to {b.check_out} ({b.nights} Nights)</Text>
                        {b.voucher_number && (
                          <Text style={{ color: '#15803D', fontWeight: '700', marginTop: 4 }}>
                            Voucher: #{b.voucher_number}
                          </Text>
                        )}
                      </View>
                    ))}
                  </View>
                )}

                {memberSubTab === 'ledger' && (
                  <View style={{ gap: 10 }}>
                    {ledger.map((l) => (
                      <View key={l.id} style={styles.card}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.itemTitle}>{l.type}</Text>
                          <Text style={{ color: l.nights >= 0 ? '#15803D' : '#B45309', fontWeight: '800' }}>
                            {l.nights > 0 ? `+${l.nights}` : l.nights} Nights
                          </Text>
                        </View>
                        <Text style={styles.muted}>{l.description}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {memberSubTab === 'admin' && member.role === 'admin' && (
                  <View style={{ gap: 12 }}>
                    <View style={styles.card}>
                      <Text style={styles.cardHeading}>Admin Reservation Queue</Text>
                      {bookings.map((b) => (
                        <View key={b.id} style={styles.adminBookingItem}>
                          <Text style={styles.refText}>{b.reference_number} · {b.status}</Text>
                          <Text style={styles.itemTitle}>{b.resort_name}</Text>
                          <Text style={styles.muted}>{b.member_name} ({b.check_in} to {b.check_out})</Text>
                          {b.status !== 'Confirmed' && (
                            <TouchableOpacity
                              onPress={() => handleAdminConfirm(b.id)}
                              style={[styles.primaryBtn, { marginTop: 8, paddingVertical: 10 }]}
                            >
                              <Text style={styles.primaryBtnText}>Verify & Issue Voucher</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </View>
                    <View style={styles.card}>
                      <Text style={styles.cardHeading}>Quick Night Adjustment</Text>
                      <TouchableOpacity onPress={() => handleAdminAdjustNight(1)} style={styles.primaryBtn}>
                        <Text style={styles.primaryBtnText}>+1 Bonus Night to {member.membership_id}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {activeTab === 'itinerary' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Destination Sightseeing & Dates</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 12 }}>
              {EXPO_ITINERARIES.map((g) => (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => {
                    setSelectedDestId(g.id);
                    setReqSubmittedRef(null);
                  }}
                  style={[styles.pillBtn, selectedDestId === g.id && styles.pillBtnActive]}
                >
                  <Text style={[styles.pillText, selectedDestId === g.id && styles.pillTextActive]}>
                    {g.destination}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.card}>
              <Text style={styles.cardHeading}>{activeGuide.destination} ({activeGuide.region})</Text>
              <Text style={styles.muted}>Best Time: {activeGuide.bestTime}</Text>
              <Text style={[styles.infoBox, { backgroundColor: '#EEF2FF', color: '#3730A3' }]}>
                Bachelors: {activeGuide.bachelorSeason}
              </Text>
              <Text style={[styles.infoBox, { backgroundColor: '#ECFDF5', color: '#065F46' }]}>
                Families: {activeGuide.familySeason}
              </Text>

              {activeGuide.zones.map((z, idx) => (
                <View key={idx} style={{ marginTop: 12, gap: 8 }}>
                  <Text style={{ fontWeight: '800', color: '#0F172A' }}>{z.title}</Text>
                  {z.spots.map((s) => (
                    <View key={s.id} style={styles.spotCard}>
                      <Text style={styles.itemTitle}>{s.name}</Text>
                      <Text style={{ fontSize: 11, color: '#15803D', fontWeight: '700' }}>
                        {s.distanceKm} · Open {s.openTime} – {s.closeTime}
                      </Text>
                      <Text style={styles.muted}>{s.highlights}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>

            <View style={[styles.card, { marginTop: 14, backgroundColor: '#0F172A' }]}>
              <Text style={[styles.cardHeading, { color: '#fff' }]}>Select Dates for Property List</Text>
              <Text style={{ color: '#CBD5E1', fontSize: 12, marginBottom: 10 }}>
                Property lists for specific dates are shared privately by our Bengaluru desk.
              </Text>
              {reqSubmittedRef ? (
                <Text style={{ color: '#4ade80', fontWeight: '700' }}>
                  Request {reqSubmittedRef} shared! Our team will send matching properties for {checkInDate} to {checkOutDate}.
                </Text>
              ) : (
                <View style={{ gap: 10 }}>
                  <View style={styles.rowGap}>
                    {(['Family', 'Bachelors', 'Couple'] as const).map((t) => (
                      <TouchableOpacity
                        key={t}
                        onPress={() => setTravelerType(t)}
                        style={[styles.pillBtn, travelerType === t && styles.pillBtnActive]}
                      >
                        <Text style={[styles.pillText, travelerType === t && styles.pillTextActive]}>{t}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    value={checkInDate}
                    onChangeText={setCheckInDate}
                    placeholder="Check-In (YYYY-MM-DD)"
                    placeholderTextColor="#6B7280"
                    style={styles.input}
                  />
                  <TextInput
                    value={checkOutDate}
                    onChangeText={setCheckOutDate}
                    placeholder="Check-Out (YYYY-MM-DD)"
                    placeholderTextColor="#6B7280"
                    style={styles.input}
                  />
                  <TextInput value={reqName} onChangeText={setReqName} placeholder="Full Name *" placeholderTextColor="#6B7280" style={styles.input} />
                  <TextInput value={reqPhone} onChangeText={setReqPhone} placeholder="Mobile (WhatsApp) *" placeholderTextColor="#6B7280" style={styles.input} />
                  <TextInput value={reqEmail} onChangeText={setReqEmail} placeholder="Email Address" placeholderTextColor="#6B7280" style={styles.input} />
                  <TouchableOpacity onPress={handleShareItineraryDates} style={[styles.primaryBtn, { backgroundColor: '#DC2626' }]}>
                    <Text style={styles.primaryBtnText}>Share Dates & Get Property List</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}

        {activeTab === 'plans' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Red & Purple Memberships</Text>
            {EXPO_PLANS.map((p) => (
              <View
                key={p.id}
                style={[
                  styles.card,
                  { borderLeftWidth: 5, borderLeftColor: p.tierColor === 'red' ? '#DC2626' : '#7C3AED' }
                ]}
              >
                <Text style={styles.itemTitle}>{p.name}</Text>
                <Text style={styles.muted}>{p.tenure} · {p.coverage}</Text>
                <Text style={{ fontSize: 22, fontWeight: '900', color: '#0F172A', marginTop: 6 }}>{p.price}</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#15803D', marginBottom: 8 }}>{p.amc}</Text>
                {p.highlights.map((h, i) => (
                  <Text key={i} style={styles.muted}>✓ {h}</Text>
                ))}
              </View>
            ))}
          </View>
        )}

        {activeTab === 'brands' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Affiliated Hospitality Brands (3★ & 4★)</Text>
            {EXPO_AFFILIATED_BRANDS.map((b, i) => (
              <View key={i} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{b.name}</Text>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>{b.tier}</Text>
                </View>
                <Text style={styles.muted}>{b.count} · {b.places}</Text>
              </View>
            ))}
          </View>
        )}

        {activeTab === 'profile' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Profile & Live OTA Updates</Text>

            {/* Account Summary */}
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardHeading}>{member ? member.name : 'Guest Explorer'}</Text>
                <View style={styles.otaBadge}>
                  <Text style={styles.otaBadgeText}>{member ? member.status : 'Not Signed In'}</Text>
                </View>
              </View>
              {member ? (
                <>
                  <Text style={styles.muted}>Membership ID: {member.membership_id}</Text>
                  <Text style={styles.muted}>Plan: {member.plan_name}</Text>
                  <Text style={styles.muted}>Phone: {member.phone} · Email: {member.email}</Text>
                  <TouchableOpacity
                    onPress={handleLogout}
                    style={[styles.demoBtn, { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', marginTop: 8 }]}
                  >
                    <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 12 }}>Sign Out of Account</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.muted}>
                    Sign in with Mobile OTP or Membership ID to view your Digital Member Card and bookings.
                  </Text>
                  <TouchableOpacity
                    onPress={() => setActiveTab('member')}
                    style={[styles.primaryBtn, { marginTop: 8 }]}
                  >
                    <Text style={styles.primaryBtnText}>Go to Member Login</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            {/* Live OTA & App Update Center */}
            <View style={[styles.card, { borderColor: '#86EFAC', borderWidth: 1.5 }]}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardHeading}>App Updates & Live OTA</Text>
                <View style={[styles.otaBadge, otaUpdateAvailable && { backgroundColor: '#FEF3C7' }]}>
                  <Text style={[styles.otaBadgeText, otaUpdateAvailable && { color: '#92400E' }]}>
                    {otaUpdateAvailable ? 'Update Available' : 'Up to Date'}
                  </Text>
                </View>
              </View>

              <View style={styles.otaInfoBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>Installed App Version:</Text>
                  <Text style={{ fontWeight: '800', color: '#0F172A', fontSize: 12 }}>
                    v{CURRENT_APP_VERSION} (Build {CURRENT_BUILD_CODE})
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>Latest Live Version:</Text>
                  <Text style={{ fontWeight: '800', color: '#15803D', fontSize: 12 }}>
                    v{latestRemoteVersion} (OTA #{otaRevision})
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>Last OTA Sync:</Text>
                  <Text style={{ fontWeight: '600', color: '#4B5563', fontSize: 11 }}>{lastOtaChecked}</Text>
                </View>
              </View>

              <Text style={styles.muted}>What’s New: {otaReleaseNotes}</Text>

              <View style={[styles.rowGap, { marginTop: 6 }]}>
                <TouchableOpacity
                  onPress={() => checkLiveOtaUpdate(true)}
                  disabled={isCheckingOta}
                  style={[styles.primaryBtn, { flex: 1 }]}
                >
                  {isCheckingOta ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Check for OTA Update</Text>
                  )}
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => Linking.openURL(otaApkUrl)}
                style={[styles.demoBtn, { backgroundColor: '#ECFDF5', borderColor: '#86EFAC', marginTop: 6 }]}
              >
                <Text style={{ color: '#15803D', fontWeight: '800', fontSize: 12 }}>
                  Update App Now (Download Latest APK)
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Proper Mobile App Company Footer */}
        <View style={styles.appFooter}>
          <View style={styles.footerLogoPill}>
            <Image source={MYHOLIDAY_LOGO} style={styles.footerLogoImg} resizeMode="contain" />
          </View>
          <Text style={styles.footerTagline}>
            Your Holidays. Your World. Your Membership. · myholidayz.in
          </Text>
          <Text style={styles.footerMeta}>
            No. 19/1, Chetana Tower, Infantry Road Cross, Shivaji Nagar, Bengaluru – 560001
          </Text>
          <Text style={styles.footerMeta}>
            Helpline: +91 73533 33701 · enquiry@myholidayz.in
          </Text>
          <Text style={styles.footerGuarantee}>
            ✓ 15-Day Look-in Guarantee · App v{CURRENT_APP_VERSION} (OTA #{otaRevision})
          </Text>
        </View>
      </ScrollView>

      {/* Native Bottom SafeAreaView for Android Gesture / Navigation Bar */}
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: '#FFFFFF' }}>
        <View style={styles.bottomNav}>
          {(
            [
              { id: 'member', label: 'Card' },
              { id: 'itinerary', label: 'Itineraries' },
              { id: 'plans', label: 'Plans' },
              { id: 'brands', label: 'Brands' },
              { id: 'profile', label: 'Profile' }
            ] as const
          ).map((tab) => (
            <TouchableOpacity
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[styles.navItem, activeTab === tab.id && styles.navItemActive]}
            >
              <Text style={[styles.navText, activeTab === tab.id && styles.navTextActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAF8' },
  topStrip: {
    backgroundColor: '#15803D',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 6
  },
  topStripText: {
    color: '#DCFCE7',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center'
  },
  mainHeader: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB'
  },
  headerLogoImg: { width: 108, height: 34 },
  updateHeaderPill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999
  },
  updateHeaderText: { color: '#15803D', fontSize: 11, fontWeight: '800' },
  loginLogoWrap: { alignItems: 'center', marginBottom: 6 },
  loginLogoImg: { width: 150, height: 46 },
  cardLogoBadge: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  cardLogoImg: { width: 92, height: 28 },
  logoutPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999
  },
  logoutText: { color: '#DC2626', fontSize: 11, fontWeight: '700' },
  otaBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999
  },
  otaBadgeText: { color: '#15803D', fontSize: 11, fontWeight: '800' },
  otaInfoBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 6,
    marginVertical: 4
  },
  appFooter: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 18,
    gap: 6,
    alignItems: 'center'
  },
  footerLogoPill: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 4
  },
  footerLogoImg: { width: 100, height: 30 },
  footerTagline: { color: '#E2E8F0', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  footerMeta: { color: '#94A3B8', fontSize: 10, textAlign: 'center', lineHeight: 15 },
  footerGuarantee: { color: '#4ade80', fontSize: 11, fontWeight: '700', marginTop: 4 },
  body: { flex: 1 },
  section: { padding: 16, gap: 12 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 6
  },
  cardHeading: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  muted: { fontSize: 12, color: '#6B7280', lineHeight: 18 },
  label: { fontSize: 11, fontWeight: '700', color: '#374151', marginTop: 4 },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827'
  },
  otpInput: { textAlign: 'center', letterSpacing: 6, fontWeight: '800', fontSize: 18 },
  segmentRow: { flexDirection: 'row', backgroundColor: '#F3F4F6', borderRadius: 12, padding: 4, marginVertical: 8 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: '#15803D' },
  segmentText: { fontSize: 12, fontWeight: '700', color: '#4B5563' },
  segmentTextActive: { color: '#fff' },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  otpSendBtn: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12
  },
  otpSendText: { color: '#15803D', fontWeight: '800', fontSize: 12 },
  otpBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: 10,
    borderRadius: 10
  },
  otpBannerText: { color: '#15803D', fontWeight: '700', fontSize: 12 },
  primaryBtn: {
    backgroundColor: '#15803D',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center'
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  demoHeading: { fontSize: 10, fontWeight: '700', color: '#6B7280', textAlign: 'center', marginTop: 6 },
  demoBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  pillBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999
  },
  pillBtnActive: { backgroundColor: '#15803D', borderColor: '#15803D' },
  pillText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  pillTextActive: { color: '#fff' },
  memberCard: { borderRadius: 22, padding: 20, gap: 14 },
  memberCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  memberCardBrand: { color: '#fff', fontWeight: '900', fontSize: 16, letterSpacing: 1 },
  tierBadge: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tierBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  cardLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: '700' },
  cardNumber: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: 1.5 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  cardValue: { color: '#fff', fontSize: 13, fontWeight: '700' },
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  refText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  itemTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  adminBookingItem: { paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F3F4F6', marginTop: 6 },
  infoBox: { padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '600', marginTop: 4 },
  spotCard: { backgroundColor: '#F9FAFB', padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB', gap: 2 },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 4
  },
  navItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
  navItemActive: { backgroundColor: '#ECFDF5' },
  navText: { fontSize: 11, fontWeight: '700', color: '#6B7280' },
  navTextActive: { color: '#15803D' }
});
