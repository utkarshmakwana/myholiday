import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, Linking, Modal, Share, Text, TouchableOpacity, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { C, S, tierOf } from '../theme';
import { Badge, Bullet, Button, Card, Empty, ICONS, KV, ListRow, Notice, Progress, Screen, Section, Stat, statusTone } from '../components/ui';
import { QRCode } from '../components/QRCode';
import { ENTITLEMENT_RULES, LOGO, SUPPORT } from '../data/catalog';
import { EXPO_PLANS, ExpoMembershipPlan } from '../data/appData';
import { cardStatus, fmtDate, inr, makeQrToken, maskPhone, parseISO, registerQrToken, todayISO, toISO } from '../lib/api';
import { ServiceRequest } from '../lib/types';
import { refNo, uid } from '../lib/store';
import { MemberRow } from '../lib/supabase';

// ---------- helpers ----------
export function planFor(m: MemberRow | null): ExpoMembershipPlan | null {
  if (!m) return null;
  const exact = EXPO_PLANS.find((p) => p.name.toLowerCase() === (m.plan_name || '').toLowerCase());
  if (exact) return exact;
  const ten = /10/.test(m.plan_name || m.plan_id || '') ? '10' : '5';
  return EXPO_PLANS.find((p) => p.tierColor === m.tier_color && p.id.endsWith(ten)) || EXPO_PLANS.find((p) => p.tierColor === m.tier_color) || null;
}

const priceNum = (s: string) => Number((s || '').replace(/[^\d]/g, '')) || 0;

const initials = (name: string) =>
  (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

function yearsBetween(a?: string, b?: string) {
  if (!a || !b) return '—';
  const y = (parseISO(b).getTime() - parseISO(a).getTime()) / (365.25 * 86400000);
  return `${Math.round(y)} years`;
}

function NoMember() {
  const { navigate, t } = useApp();
  return (
    <View style={{ gap: 12 }}>
      <Empty icon={ICONS.card} title={t('noMembership')} body="Already a My Holidayz member? Link your membership to see your digital card, entitlements and bookings." action="Link existing membership" onAction={() => navigate('LinkMembership')} />
      <Section title="Membership plans">
        {EXPO_PLANS.map((p) => (
          <Card key={p.id} style={{ borderLeftWidth: 5, borderLeftColor: tierOf(p.tierColor).bg }}>
            <Text style={S.h3}>{p.name}</Text>
            <Text style={S.small}>
              {p.tenure} · {p.coverage}
            </Text>
            <Text style={[S.h2, { marginTop: 4 }]}>{p.price}</Text>
            <Text style={[S.small, { color: C.primary, fontWeight: '700' }]}>{p.amc}</Text>
            {p.highlights.map((h) => (
              <Bullet key={h} icon="✓" text={h} />
            ))}
            <Button title="Enquire" variant="secondary" small onPress={() => navigate('Support')} style={{ marginTop: 6 }} />
          </Card>
        ))}
      </Section>
    </View>
  );
}

function MiniCard({ m, onPress }: { m: MemberRow; onPress: () => void }) {
  const tier = tierOf(m.tier_color);
  const status = cardStatus(m);
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={{ backgroundColor: tier.bg, borderRadius: 20, padding: 18, gap: 10 }}>
      <View style={S.between}>
        <View style={{ backgroundColor: C.white, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
          <Image source={LOGO} style={{ width: 86, height: 26 }} resizeMode="contain" />
        </View>
        <Text style={{ color: tier.chip, fontWeight: '900', fontSize: 11 }}>{tier.label}</Text>
      </View>
      <Text style={{ color: C.white, fontSize: 20, fontWeight: '900', letterSpacing: 1.5 }}>{m.membership_id}</Text>
      <View style={S.between}>
        <Text style={{ color: C.white, fontWeight: '700' }}>{m.name}</Text>
        <Badge text={status} tone={statusTone(status)} />
      </View>
      <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11 }}>Valid thru {fmtDate(m.end_date)} · Tap to open card</Text>
    </TouchableOpacity>
  );
}

// ---------- Membership tab ----------
export function MembershipScreen(_: { params?: any }) {
  const { member, navigate, t, refresh, refreshing } = useApp();
  return (
    <Screen title={t('membership')} back={null} onRefresh={member ? refresh : undefined} refreshing={refreshing}>
      {!member ? (
        <NoMember />
      ) : (
        <>
          <MiniCard m={member} onPress={() => navigate('MembershipCard')} />
          <Card>
            <ListRow icon={ICONS.card} title="Digital membership card" subtitle="QR verification, share, full-screen" onPress={() => navigate('MembershipCard')} />
            <ListRow icon={ICONS.info} title="Membership details" subtitle={member.plan_name} onPress={() => navigate('MembershipDetails')} />
            <ListRow icon={ICONS.gift} title="Membership benefits" subtitle="Privileges, resort access, discounts" onPress={() => navigate('Benefits')} />
            <ListRow icon={ICONS.moon} title="Holiday entitlement" subtitle={`${member.remaining_nights} of ${member.annual_nights} nights remaining`} onPress={() => navigate('Entitlements')} />
            <ListRow icon={ICONS.doc} title="Membership documents" subtitle="Agreement, certificate, receipts" onPress={() => navigate('Documents')} />
            <ListRow icon={ICONS.renew} title="Renewal" subtitle={`Expires ${fmtDate(member.end_date)}`} onPress={() => navigate('Renewal')} />
            <ListRow icon={ICONS.upgrade} title="Upgrade" subtitle="Compare plans and request an upgrade" onPress={() => navigate('Upgrade')} />
            <ListRow icon={ICONS.family} title="Family members & co-applicants" onPress={() => navigate('Family')} />
            <ListRow icon={ICONS.pay} title="Payments & transactions" onPress={() => navigate('Payments')} />
            <ListRow icon={ICONS.offer} title="Member offers" onPress={() => navigate('Offers')} />
          </Card>
        </>
      )}
    </Screen>
  );
}

// ---------- Digital card ----------
const QR_TTL = 5 * 60;

function useRotatingToken(memberId?: string) {
  const [token, setToken] = useState('');
  const [left, setLeft] = useState(QR_TTL);
  useEffect(() => {
    if (!memberId) return;
    let issuedAt = 0;
    const rotate = () => {
      const t = makeQrToken();
      issuedAt = Date.now();
      setToken(t);
      registerQrToken(memberId, t, 10);
    };
    rotate();
    setLeft(QR_TTL);
    const iv = setInterval(() => {
      const remaining = QR_TTL - Math.floor((Date.now() - issuedAt) / 1000);
      if (remaining <= 0) {
        rotate();
        setLeft(QR_TTL);
      } else setLeft(remaining);
    }, 1000);
    return () => clearInterval(iv);
  }, [memberId]);
  const mm = Math.floor(left / 60);
  const ss = `${left % 60}`.padStart(2, '0');
  return { token, countdown: `${mm}:${ss}` };
}

export function MembershipCardScreen(_: { params?: any }) {
  const { member, prefs, navigate } = useApp();
  const { token, countdown } = useRotatingToken(member?.membership_id);
  const flip = useRef(new Animated.Value(0)).current;
  const [back, setBack] = useState(false);
  const [full, setFull] = useState(false);

  if (!member)
    return (
      <Screen title="Digital membership card">
        <NoMember />
      </Screen>
    );

  const tier = tierOf(member.tier_color);
  const status = cardStatus(member);
  const plan = planFor(member);
  const qrValue = `MYHZ-VERIFY:${token}`;

  const toggle = () => {
    Animated.spring(flip, { toValue: back ? 0 : 1, useNativeDriver: true, friction: 8, tension: 10 }).start();
    setBack(!back);
  };
  const frontRot = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRot = flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  const share = () =>
    Share.share({
      message: `My Holidayz Membership\n${member.name}\nMembership No: ${member.membership_id}\nCategory: ${tier.label} – ${member.plan_name}\nValid: ${fmtDate(member.start_date)} to ${fmtDate(member.end_date)}\nStatus: ${status}\nHelpline: ${SUPPORT.phoneLabel}`,
    });

  const face = { backfaceVisibility: 'hidden' as const, borderRadius: 22, padding: 18, minHeight: 230, backgroundColor: tier.bg };

  return (
    <Screen title="Digital membership card" subtitle="Tap the card to flip">
      <TouchableOpacity activeOpacity={1} onPress={toggle} style={{ minHeight: 230 }}>
        {/* Front */}
        <Animated.View style={[face, { transform: [{ perspective: 1000 }, { rotateY: frontRot }], gap: 12 }]}>
          <View style={S.between}>
            <View style={{ backgroundColor: C.white, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Image source={LOGO} style={{ width: 92, height: 28 }} resizeMode="contain" />
            </View>
            <View style={{ backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
              <Text style={{ color: tier.chip, fontWeight: '900', fontSize: 10 }}>{tier.label}</Text>
            </View>
          </View>
          <View style={[S.row, { gap: 12 }]}>
            {prefs.showPhotoOnCard ? (
              <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: tier.chip }}>
                <Text style={{ color: C.white, fontWeight: '900', fontSize: 18 }}>{initials(member.name)}</Text>
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={cl.label}>MEMBER NAME</Text>
              <Text style={[cl.value, { fontSize: 16 }]}>{member.name}</Text>
            </View>
          </View>
          <View>
            <Text style={cl.label}>MEMBERSHIP NUMBER</Text>
            <Text style={{ color: C.white, fontSize: 22, fontWeight: '900', letterSpacing: 1.5 }}>{member.membership_id}</Text>
          </View>
          <Text style={[cl.value, { fontSize: 12 }]}>{member.plan_name}</Text>
          <View style={[S.between, { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)', paddingTop: 10 }]}>
            <View>
              <Text style={cl.label}>ISSUED</Text>
              <Text style={cl.value}>{fmtDate(member.start_date)}</Text>
            </View>
            <View>
              <Text style={cl.label}>VALID THRU</Text>
              <Text style={cl.value}>{fmtDate(member.end_date)}</Text>
            </View>
            <Badge text={status} tone={statusTone(status)} />
          </View>
        </Animated.View>
        {/* Back */}
        <Animated.View style={[face, { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: tier.bg2, transform: [{ perspective: 1000 }, { rotateY: backRot }] }]}>
          <View style={[S.row, { gap: 14, alignItems: 'flex-start' }]}>
            <View style={{ backgroundColor: C.white, padding: 6, borderRadius: 10 }}>{token ? <QRCode value={qrValue} size={120} /> : null}</View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[cl.value, { fontSize: 12 }]}>Scan to verify membership</Text>
              <Text style={{ color: tier.chip, fontSize: 11, fontWeight: '800' }}>Refreshes in {countdown}</Text>
              {(plan?.highlights || []).slice(0, 3).map((h) => (
                <Text key={h} style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11 }}>
                  ✓ {h}
                </Text>
              ))}
            </View>
          </View>
          <View style={{ marginTop: 'auto', gap: 2 }}>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11 }}>Helpline: {SUPPORT.phoneLabel} · {SUPPORT.email}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 10 }}>This card is the property of My Holidayz and is non-transferable.</Text>
          </View>
        </Animated.View>
      </TouchableOpacity>

      <View style={S.row}>
        <Button title="Flip card" variant="outline" onPress={toggle} style={{ flex: 1 }} small />
        <Button title="Full screen" variant="secondary" onPress={() => setFull(true)} style={{ flex: 1 }} small />
      </View>
      <View style={S.row}>
        <Button title="Share" icon={ICONS.share} variant="outline" onPress={share} style={{ flex: 1 }} small />
        <Button
          title="Download"
          icon={ICONS.download}
          variant="outline"
          small
          style={{ flex: 1 }}
          onPress={() =>
            Alert.alert('Download card', 'Saving the card as an image or PDF will be available in the next app build. You can share the card details now.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Share instead', onPress: share },
            ])
          }
        />
      </View>
      <Button title="Add to Google Wallet / Apple Wallet" icon={ICONS.wallet} variant="dark" onPress={() => Alert.alert('Coming soon', 'Wallet passes for your membership card are coming soon.')} />

      <Notice text="The QR code holds only a secure, short-lived token — no personal data. Authorised resort staff scan it and our server returns your name, membership ID, category, validity and current status." />

      <Section title="Your benefits">
        <Card>
          {(plan?.highlights || ['Holiday booking privileges at partner resorts']).map((h) => (
            <Bullet key={h} icon="✓" text={h} />
          ))}
          <Button title="View all benefits" variant="ghost" small onPress={() => navigate('Benefits')} />
        </Card>
      </Section>

      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)}>
        <View style={{ flex: 1, backgroundColor: tier.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
          <View style={{ backgroundColor: C.white, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Image source={LOGO} style={{ width: 130, height: 40 }} resizeMode="contain" />
          </View>
          <Text style={{ color: C.white, fontSize: 22, fontWeight: '900' }}>{member.name}</Text>
          <Text style={{ color: C.white, fontSize: 26, fontWeight: '900', letterSpacing: 2 }}>{member.membership_id}</Text>
          <Text style={{ color: tier.chip, fontWeight: '800' }}>
            {tier.label} · Valid thru {fmtDate(member.end_date)}
          </Text>
          <Badge text={status} tone={statusTone(status)} />
          <View style={{ backgroundColor: C.white, padding: 12, borderRadius: 16 }}>{token ? <QRCode value={qrValue} size={240} /> : null}</View>
          <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>Refreshes in {countdown}</Text>
          <Button title="Close" variant="outline" onPress={() => setFull(false)} style={{ alignSelf: 'stretch' }} />
        </View>
      </Modal>
    </Screen>
  );
}

const cl = {
  label: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: '700' as const },
  value: { color: C.white, fontSize: 13, fontWeight: '700' as const },
};

// ---------- Details ----------
export function MembershipDetailsScreen(_: { params?: any }) {
  const { member, family, navigate } = useApp();
  if (!member)
    return (
      <Screen title="Membership details">
        <NoMember />
      </Screen>
    );
  const plan = planFor(member);
  const co = family.filter((f) => f.kind === 'Co-applicant');
  const status = cardStatus(member);
  return (
    <Screen title="Membership details">
      <Card>
        <KV k="Membership ID" v={member.membership_id} bold />
        <KV k="Membership plan" v={member.plan_name} />
        <KV k="Category" v={tierOf(member.tier_color).label} />
        <KV k="Activation date" v={fmtDate(member.start_date)} />
        <KV k="Expiry date" v={fmtDate(member.end_date)} />
        <KV k="Duration" v={yearsBetween(member.start_date, member.end_date)} />
        <View style={S.between}>
          <Text style={S.body}>Status</Text>
          <Badge text={status} tone={statusTone(status)} />
        </View>
      </Card>
      <Section title="Primary member">
        <Card>
          <KV k="Name" v={member.name} />
          <KV k="Mobile" v={maskPhone(member.phone)} />
          <KV k="Email" v={member.email} />
        </Card>
      </Section>
      <Section title="Co-applicant" action="Manage" onAction={() => navigate('Family')}>
        <Card>
          {co.length ? (
            co.map((c) => (
              <View key={c.id} style={S.between}>
                <View>
                  <Text style={S.h3}>{c.name}</Text>
                  <Text style={S.small}>{c.relation}</Text>
                </View>
                <Badge text={c.status} tone={statusTone(c.status)} />
              </View>
            ))
          ) : (
            <Text style={S.body}>None registered. Add a co-applicant from Family members (requires company approval).</Text>
          )}
        </Card>
      </Section>
      <Section title="Benefits summary" action="See all" onAction={() => navigate('Benefits')}>
        <Card>
          {(plan?.highlights || []).map((h) => (
            <Bullet key={h} icon="✓" text={h} />
          ))}
          <Text style={S.small}>{plan ? `${plan.tenure} · ${plan.coverage}` : ''}</Text>
        </Card>
      </Section>
    </Screen>
  );
}

// ---------- Benefits ----------
export function BenefitsScreen(_: { params?: any }) {
  const { member, navigate } = useApp();
  const plan = planFor(member);
  const purple = member?.tier_color === 'purple';
  return (
    <Screen title="Membership benefits" subtitle={member?.plan_name}>
      <Section title="Included benefits">
        <Card>
          {(plan?.highlights || ['Annual holiday nights at partner resorts']).map((h) => (
            <Bullet key={h} icon="✓" text={h} />
          ))}
        </Card>
      </Section>
      <Section title="Holiday booking privileges">
        <Card>
          <Bullet text={`${member?.annual_nights ?? 7} holiday nights every membership year`} />
          <Bullet text="Request bookings any time through the app or reservation desk" />
          <Bullet text="Priority handling for peak-season requests made 30+ days ahead" />
        </Card>
      </Section>
      <Section title="Resort access">
        <Card>
          <Bullet text={purple ? 'India & International – partner resorts across 195 countries' : 'India & Asia – partner resorts across India and select Asian destinations'} />
          <Bullet text="1,000+ affiliated 3★ and 4★ resorts and hotels" />
        </Card>
      </Section>
      <Section title="Member-exclusive discounts & offers" action="View offers" onAction={() => navigate('Offers')}>
        <Card>
          <Bullet text="Discounts on room upgrades, spa and dining at partner resorts" />
          <Bullet text="Seasonal packages and limited-period promotions for members" />
          <Bullet text="Referral rewards: 2 bonus nights per successful referral" />
        </Card>
      </Section>
      <Section title="Additional services">
        <Card>
          <Bullet text="Dedicated holiday concierge for itinerary planning" />
          <Bullet text={`Member helpline ${SUPPORT.phoneLabel} (${SUPPORT.hours})`} />
          <Bullet text="WhatsApp support for bookings and queries" />
        </Card>
      </Section>
      <Section title="Applicable restrictions">
        <Card>
          <Bullet icon="!" color={C.amber} text="Bookings are subject to availability and confirmation by the reservation desk" />
          <Bullet icon="!" color={C.amber} text="Peak season, blackout dates and minimum/maximum stay rules apply" />
          <Bullet icon="!" color={C.amber} text="Extra guests, upgrades and AMC are charged separately" />
          <Bullet icon="!" color={C.amber} text="Benefits are governed by your membership agreement" />
        </Card>
      </Section>
    </Screen>
  );
}

// ---------- Entitlements ----------
export function EntitlementsScreen(_: { params?: any }) {
  const { member, ent, ledger, bookings, navigate } = useApp();
  const [open, setOpen] = useState<number | null>(null);
  if (!member || !ent)
    return (
      <Screen title="Holiday entitlement">
        <NoMember />
      </Screen>
    );
  const mine = bookings.filter((b) => b.member_id === member.membership_id);
  return (
    <Screen title="Holiday entitlement" subtitle={`Valid ${fmtDate(ent.validFrom)} – ${fmtDate(ent.validTo)}`}>
      <Card>
        <View style={S.row}>
          <Stat label="Allocated" value={ent.allocated} />
          <Stat label="Used" value={ent.used} color={C.amber} />
          <Stat label="Remaining" value={ent.remaining} color={C.primary} />
        </View>
        <View style={S.row}>
          <Stat label="Pending" value={ent.pending} color={C.blue} />
          <Stat label="Available" value={ent.available} color={C.primary} />
          <Stat label="Expiring" value={ent.expiring} color={C.accent} />
        </View>
        <Text style={[S.small, { marginTop: 6 }]}>Used this year</Text>
        <Progress value={ent.used} max={ent.allocated} color={C.amber} />
        <Text style={S.small}>Remaining</Text>
        <Progress value={ent.remaining} max={ent.allocated} />
        {ent.expiring > 0 ? <Notice tone="amber" text={`${ent.expiring} night(s) expire on ${fmtDate(ent.validTo)} unless carried forward as per your plan.`} /> : null}
        <Button title="Book a holiday" onPress={() => navigate('Booking')} style={{ marginTop: 6 }} />
      </Card>

      <Section title="Entitlement ledger">
        {ledger.length === 0 ? (
          <Empty icon={ICONS.history} title="No ledger entries yet" />
        ) : (
          ledger.map((l) => (
            <Card key={l.id}>
              <View style={S.between}>
                <Text style={S.h3}>{l.type}</Text>
                <Text style={{ fontWeight: '900', color: l.nights >= 0 ? C.primary : C.amber }}>
                  {l.nights > 0 ? `+${l.nights}` : l.nights} nights
                </Text>
              </View>
              <Text style={S.body}>{l.description}</Text>
              <Text style={S.small}>
                {fmtDate(l.date || l.created_at)} · Ref {l.reference_id} · Balance {l.balance_after}
              </Text>
            </Card>
          ))
        )}
      </Section>

      <Section title="Holiday usage history">
        {mine.length === 0 ? (
          <Empty icon={ICONS.holidays} title="No holidays yet" />
        ) : (
          mine.map((b) => (
            <Card key={b.id} onPress={() => navigate('BookingDetail', { id: b.id })}>
              <View style={S.between}>
                <Text style={[S.h3, { flex: 1 }]}>{b.resort_name}</Text>
                <Badge text={b.status} tone={statusTone(b.status)} />
              </View>
              <Text style={S.small}>
                {fmtDate(b.check_in)} → {fmtDate(b.check_out)} · {b.nights} night(s) · {b.reference_number}
              </Text>
            </Card>
          ))
        )}
      </Section>

      <Section title="Entitlement rules">
        <Card>
          {ENTITLEMENT_RULES.map((r, i) => (
            <TouchableOpacity key={r.title} onPress={() => setOpen(open === i ? null : i)} style={{ paddingVertical: 8, borderBottomWidth: i < ENTITLEMENT_RULES.length - 1 ? 1 : 0, borderBottomColor: C.border }}>
              <View style={S.between}>
                <Text style={S.h3}>{r.title}</Text>
                <Text style={{ color: C.muted, fontWeight: '900' }}>{open === i ? '−' : '+'}</Text>
              </View>
              {open === i ? <Text style={[S.body, { marginTop: 4 }]}>{r.body}</Text> : null}
            </TouchableOpacity>
          ))}
        </Card>
      </Section>
      <Notice text="Balances are maintained by My Holidayz as per your membership agreement. Nights are deducted only after a booking is confirmed." />
    </Screen>
  );
}

// ---------- Documents ----------
const DOCS = [
  { key: 'agreement', title: 'Membership agreement', icon: ICONS.doc },
  { key: 'welcome', title: 'Welcome letter', icon: ICONS.mail },
  { key: 'certificate', title: 'Membership certificate', icon: ICONS.gift },
  { key: 'receipts', title: 'Payment receipts', icon: ICONS.pay },
];

export function DocumentsScreen(_: { params?: any }) {
  const { member, profile, requests, saveRequest, notify, navigate } = useApp();
  const docReqs = requests.filter((r) => r.kind === 'Document Request');
  const email = member?.email || profile?.email || 'your registered email';
  const request = (title: string) => {
    const r: ServiceRequest = { id: uid(), number: refNo('MYH-DOC'), kind: 'Document Request', details: title, status: 'Submitted', createdAt: new Date().toISOString() };
    saveRequest(r);
    notify({ category: 'Membership', title: `Document requested: ${title}`, body: `Request ${r.number}. A copy will be emailed to ${email}.` });
    Alert.alert('Request submitted', `${title} will be emailed to ${email}. Reference ${r.number}.`);
  };
  return (
    <Screen title="Membership documents">
      <Notice text={`Documents are sent securely by email to ${email}, usually within 2 working days.`} />
      <Card>
        {DOCS.map((d) => (
          <ListRow key={d.key} icon={d.icon} title={d.title} subtitle="Request a copy" onPress={() => request(d.title)} right={<Text style={S.link}>Request</Text>} />
        ))}
        <ListRow icon={ICONS.shield} title="Terms & conditions" subtitle="View in app" onPress={() => navigate('Legal', { doc: 'terms' })} />
      </Card>
      <Section title="Previous requests">
        {docReqs.length === 0 ? (
          <Text style={S.body}>No document requests yet.</Text>
        ) : (
          docReqs.map((r) => (
            <Card key={r.id}>
              <View style={S.between}>
                <Text style={S.h3}>{r.details}</Text>
                <Badge text={r.status} tone={statusTone(r.status)} />
              </View>
              <Text style={S.small}>
                {r.number} · {fmtDate(r.createdAt.slice(0, 10))}
              </Text>
            </Card>
          ))
        )}
      </Section>
    </Screen>
  );
}

// ---------- Renewal ----------
function RequestList({ kinds }: { kinds: ServiceRequest['kind'][] }) {
  const { requests } = useApp();
  const list = requests.filter((r) => kinds.includes(r.kind));
  if (!list.length) return null;
  return (
    <Section title="Your requests">
      {list.map((r) => (
        <Card key={r.id}>
          <View style={S.between}>
            <Text style={S.h3}>
              {r.kind} · {r.number}
            </Text>
            <Badge text={r.status} tone={statusTone(r.status)} />
          </View>
          <Text style={S.small}>{r.details}</Text>
          <Text style={S.small}>{fmtDate(r.createdAt.slice(0, 10))}</Text>
        </Card>
      ))}
    </Section>
  );
}

export function RenewalScreen(_: { params?: any }) {
  const { member, saveRequest, savePayment, notify, requests } = useApp();
  const openRenewal = requests.find((r) => r.kind === 'Renewal' && (r.status === 'Submitted' || r.status === 'In Progress'));
  const [done, setDone] = useState<string | null>(openRenewal?.number ?? null);
  if (!member)
    return (
      <Screen title="Membership renewal">
        <NoMember />
      </Screen>
    );
  const plan = planFor(member);
  const end = parseISO(member.end_date);
  const daysLeft = Math.round((end.getTime() - parseISO(todayISO()).getTime()) / 86400000);
  const eligible = daysLeft <= 180;
  const opens = new Date(end);
  opens.setDate(opens.getDate() - 180);

  const submit = () => {
    const number = refNo('MYH-REN');
    saveRequest({ id: uid(), number, kind: 'Renewal', details: `Renew ${member.plan_name} (expires ${member.end_date})`, status: 'Submitted', createdAt: new Date().toISOString() });
    savePayment({ id: uid(), title: `Membership renewal – ${member.plan_name}`, kind: 'Renewal', amount: 0, status: 'Pending', reference: number });
    notify({ category: 'Membership', title: 'Renewal request received', body: `Request ${number}. Our membership team will contact you with renewal charges.`, route: { name: 'Renewal' } });
    setDone(number);
  };

  return (
    <Screen title="Membership renewal">
      <Card>
        <KV k="Current plan" v={member.plan_name} />
        <KV k="Renewal date" v={fmtDate(member.end_date)} bold />
        <KV k="Days remaining" v={daysLeft >= 0 ? `${daysLeft} days` : `Expired ${-daysLeft} days ago`} />
        <View style={S.between}>
          <Text style={S.body}>Eligibility</Text>
          <Badge text={eligible ? 'Eligible to renew' : `Opens ${fmtDate(toISO(opens))}`} tone={eligible ? 'green' : 'gray'} />
        </View>
      </Card>
      <Section title="Renewal charges (indicative)">
        <Card>
          <KV k="Plan price" v={plan?.price || 'On request'} />
          <KV k="Annual maintenance" v={plan?.amc || 'On request'} />
          <Text style={S.small}>Final renewal charges are confirmed by the membership team and may include loyalty discounts.</Text>
        </Card>
      </Section>
      {done ? (
        <Card style={{ borderColor: C.primaryBorder }}>
          <Text style={S.h3}>✓ Renewal request submitted</Text>
          <Text style={S.body}>Reference {done}. We will call you to confirm charges and share a secure payment link.</Text>
        </Card>
      ) : (
        <>
          <Button title="Submit renewal request" onPress={submit} disabled={!eligible} />
          {!eligible ? <Text style={S.small}>Renewal opens 180 days before your expiry date.</Text> : null}
        </>
      )}
      <Button
        title="Pay online"
        variant="outline"
        onPress={() => Alert.alert('Online payment', 'The Razorpay payment gateway is not enabled in this app version yet. Our team will send you a secure payment link after confirming your renewal.')}
      />
      <RequestList kinds={['Renewal']} />
    </Screen>
  );
}

// ---------- Upgrade ----------
export function UpgradeScreen(_: { params?: any }) {
  const { member, saveRequest, notify, requests } = useApp();
  const openUpgrade = requests.find((r) => r.kind === 'Upgrade' && (r.status === 'Submitted' || r.status === 'In Progress'));
  const current = planFor(member);
  const idx = current ? EXPO_PLANS.findIndex((p) => p.id === current.id) : -1;
  const options = useMemo(() => EXPO_PLANS.filter((_, i) => i > idx), [idx]);
  const [sel, setSel] = useState<string | null>(options[0]?.id || null);
  const [done, setDone] = useState<string | null>(openUpgrade?.number ?? null);
  if (!member)
    return (
      <Screen title="Upgrade membership">
        <NoMember />
      </Screen>
    );
  const target = options.find((o) => o.id === sel) || null;
  const diff = target && current ? Math.max(0, priceNum(target.price) - priceNum(current.price)) : 0;

  const submit = () => {
    if (!target) return;
    const number = refNo('MYH-UPG');
    saveRequest({ id: uid(), number, kind: 'Upgrade', details: `${current?.name || member.plan_name} → ${target.name}`, status: 'Submitted', createdAt: new Date().toISOString() });
    notify({ category: 'Membership', title: 'Upgrade request received', body: `Request ${number} to upgrade to ${target.name}. Our team will contact you.`, route: { name: 'Upgrade' } });
    setDone(number);
  };

  return (
    <Screen title="Upgrade membership" subtitle={`Current: ${member.plan_name}`}>
      {options.length === 0 ? (
        <Empty icon={ICONS.star} title="You're on our top plan" body="There are no higher plans available. Contact us for bespoke options." />
      ) : (
        <>
          <Section title="Available upgrades">
            {options.map((o) => (
              <Card key={o.id} onPress={() => setSel(o.id)} style={sel === o.id ? { borderColor: C.primary, borderWidth: 2 } : undefined}>
                <View style={S.between}>
                  <Text style={S.h3}>{o.name}</Text>
                  {sel === o.id ? <Badge text="Selected" tone="green" /> : null}
                </View>
                <Text style={S.small}>
                  {o.tenure} · {o.coverage}
                </Text>
              </Card>
            ))}
          </Section>
          {target ? (
            <Section title="Compare plans">
              <View style={S.row}>
                {[current, target].map((p, i) => (
                  <Card key={i} style={{ flex: 1, alignSelf: 'stretch', backgroundColor: i ? C.primarySoft : C.white }}>
                    <Text style={S.small}>{i ? 'UPGRADE' : 'CURRENT'}</Text>
                    <Text style={S.h3}>{p?.name || member.plan_name}</Text>
                    <Text style={S.small}>{p?.coverage}</Text>
                    <Text style={[S.h3, { marginTop: 4 }]}>{p?.price}</Text>
                    {(p?.highlights || []).map((h) => (
                      <Text key={h} style={S.small}>
                        ✓ {h}
                      </Text>
                    ))}
                  </Card>
                ))}
              </View>
              <Card>
                <Text style={S.h3}>Upgrade benefits</Text>
                {target.highlights
                  .filter((h) => !(current?.highlights || []).includes(h))
                  .map((h) => (
                    <Bullet key={h} icon="✓" text={h} />
                  ))}
                {target.coverage !== current?.coverage ? <Bullet icon="✓" text={`Coverage: ${target.coverage}`} /> : null}
                <View style={S.divider} />
                <KV k="Upgrade charges (indicative)" v={diff ? inr(diff) : 'On request'} bold />
                <Text style={S.small}>Price difference before adjustments for years already used. Final amount is confirmed by the membership team.</Text>
              </Card>
            </Section>
          ) : null}
          {done ? (
            <Card style={{ borderColor: C.primaryBorder }}>
              <Text style={S.h3}>✓ Upgrade request submitted</Text>
              <Text style={S.body}>Reference {done}. Our membership team will contact you shortly.</Text>
            </Card>
          ) : (
            <Button title="Submit upgrade request" onPress={submit} disabled={!target} />
          )}
        </>
      )}
      <RequestList kinds={['Upgrade', 'Renewal']} />
      <Button title={`Questions? Call ${SUPPORT.phoneLabel}`} variant="ghost" onPress={() => Linking.openURL(`tel:${SUPPORT.phone}`)} />
    </Screen>
  );
}
