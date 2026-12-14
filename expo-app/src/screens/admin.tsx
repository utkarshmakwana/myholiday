import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { Badge, Button, Card, Chip, ChipRow, Empty, Field, KV, Notice, Screen, Stat, statusTone, ICONS } from '../components/ui';
import { C, S } from '../theme';
import { addLedgerEntry, cardStatus, fmtDate, findMemberById, syncBookingEntitlement, updateBookingStatus } from '../lib/api';
import { Booking, BOOKING_STATUSES, BookingStatus, PENDING_STATUSES } from '../lib/types';
import { MemberRow } from '../lib/supabase';

const FILTERS = ['Pending', 'All', ...BOOKING_STATUSES, 'Completed', 'Modification Requested', 'Cancellation Requested'];

export function AdminScreen(_: { params?: any }) {
  const { isAdmin, bookings, refresh, refreshing } = useApp();
  const [filter, setFilter] = useState('Pending');
  const [memberId, setMemberId] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [lookup, setLookup] = useState<MemberRow | null>(null);

  if (!isAdmin) {
    return (
      <Screen title="Admin Operations">
        <Empty icon={ICONS.lock} title="Admin access only" body="This area is available to My Holidayz reservation staff." />
      </Screen>
    );
  }

  const pending = bookings.filter((b) => PENDING_STATUSES.includes(b.status)).length;
  const confirmed = bookings.filter((b) => b.status === 'Confirmed').length;
  const list = bookings.filter((b) => (filter === 'All' ? true : filter === 'Pending' ? PENDING_STATUSES.includes(b.status) : b.status === filter));

  const adjust = async (delta: number) => {
    if (!memberId.trim()) return Alert.alert('Member ID needed', 'Enter a membership ID, e.g. MYH-PUR-5028.');
    setAdjusting(true);
    try {
      const m = await findMemberById(memberId);
      if (!m) return Alert.alert('Not found', `No member with ID ${memberId.toUpperCase()}.`);
      const next = await addLedgerEntry(m, delta, 'Admin Adjustment', `Admin adjustment (${delta > 0 ? '+' : ''}${delta}) via My Holidayz app`);
      setLookup({ ...m, remaining_nights: next });
      Alert.alert('Balance updated', `${m.membership_id}: ${next} night(s) remaining. Logged in the entitlement ledger.`);
      refresh();
    } catch (e: any) {
      Alert.alert('Failed', e?.message || 'Please try again.');
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <Screen title="Admin Operations" subtitle="Reservation desk" onRefresh={refresh} refreshing={refreshing}>
      <Notice text="Quick operations for reservation staff. The full admin web dashboard (members, plans, resorts, payments, reports) is a separate application." />
      <View style={S.row}>
        <Stat label="Total" value={bookings.length} />
        <Stat label="Pending" value={pending} color={C.amber} />
        <Stat label="Confirmed" value={confirmed} color={C.primary} />
      </View>

      <Card style={{ gap: 10 }}>
        <Text style={S.h3}>Entitlement adjustment</Text>
        <Field value={memberId} onChangeText={setMemberId} placeholder="Membership ID (e.g. MYH-PUR-5028)" autoCapitalize="characters" />
        <View style={S.row}>
          <Button title="−1 night" variant="danger" onPress={() => adjust(-1)} loading={adjusting} style={{ flex: 1 }} />
          <Button title="+1 night" onPress={() => adjust(1)} loading={adjusting} style={{ flex: 1 }} />
        </View>
        {lookup ? <Text style={S.small}>{lookup.name} · {lookup.remaining_nights} night(s) remaining</Text> : null}
      </Card>

      <Text style={S.h2}>Reservation queue</Text>
      <ChipRow options={FILTERS} value={filter} onChange={setFilter} />
      {list.length === 0 ? <Empty title="No bookings in this queue" /> : list.map((b) => <AdminBookingCard key={b.id} b={b} onChanged={refresh} />)}
    </Screen>
  );
}

function AdminBookingCard({ b, onChanged }: { b: Booking; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState<MemberRow | null | 'none'>(null);

  const setStatus = async (status: BookingStatus, extra: Partial<Booking> = {}) => {
    setBusy(true);
    try {
      const { error } = await updateBookingStatus(b.id, status, extra);
      if (error) throw new Error(error.message);
      try {
        const msg = await syncBookingEntitlement(b, status);
        if (msg) Alert.alert('Entitlement updated', msg);
      } catch (e: any) {
        Alert.alert('Status saved, but the night balance was not updated', `${e?.message || 'Unknown error'}. Adjust it manually below.`);
      }
      onChanged();
      return true;
    } catch (e: any) {
      Alert.alert('Update failed', e?.message || 'Please try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      const m = await findMemberById(b.member_id);
      setVerified(m || 'none');
    } catch (e: any) {
      Alert.alert('Lookup failed', e?.message || 'Check your internet connection.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    const voucher = `MYH-VOU-${Math.floor(10000 + Math.random() * 90000)}`;
    if (await setStatus('Confirmed', { voucher_number: voucher })) Alert.alert('Voucher issued', `${b.reference_number} confirmed with voucher ${voucher}.`);
  };

  const reject = () =>
    Alert.alert('Reject request?', `${b.reference_number} will be marked Rejected.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject', style: 'destructive', onPress: () => setStatus('Rejected') },
    ]);

  return (
    <Card>
      <View style={S.between}>
        <Text style={[S.small, { fontWeight: '800', color: C.primary }]}>{b.reference_number}</Text>
        <Badge text={b.status} tone={statusTone(b.status)} />
      </View>
      <Text style={S.h3}>{b.resort_name}</Text>
      <Text style={S.small}>
        {b.member_name} ({b.member_id}) · {fmtDate(b.check_in)} – {fmtDate(b.check_out)} · {b.nights} night(s)
      </Text>
      <Text style={S.small}>
        {b.adults}A {b.children}C · {b.room_category}
      </Text>
      {b.voucher_number ? <Text style={[S.small, { color: C.primary, fontWeight: '800' }]}>Voucher {b.voucher_number}</Text> : null}
      <View style={S.row}>
        <Button title="Verify member" variant="outline" small onPress={verify} loading={busy} style={{ flex: 1 }} />
        <Button title={open ? 'Hide' : 'Manage'} variant="secondary" small onPress={() => setOpen((v) => !v)} style={{ flex: 1 }} />
      </View>
      {verified === 'none' ? <Notice tone="red" text={`No member record found for ${b.member_id}.`} /> : null}
      {verified && verified !== 'none' ? (
        <View style={{ backgroundColor: '#F9FAFB', borderRadius: 12, padding: 10 }}>
          <KV k="Membership status" v={cardStatus(verified)} bold />
          <KV k="Plan" v={verified.plan_name} />
          <KV k="Remaining nights" v={verified.remaining_nights} />
          <KV k="Valid until" v={fmtDate(verified.end_date)} />
          {verified.remaining_nights < b.nights ? <Text style={[S.small, { color: C.accent }]}>Insufficient nights for this stay.</Text> : null}
        </View>
      ) : null}
      {open && (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Text style={S.label}>SET STATUS</Text>
          <View style={S.wrap}>
            {BOOKING_STATUSES.map((s) => (
              <Chip key={s} label={s} active={b.status === s} onPress={() => (s === 'Confirmed' ? confirm() : setStatus(s))} />
            ))}
          </View>
          {b.status !== 'Confirmed' && (
            <View style={S.row}>
              <Button title="Confirm & issue voucher" onPress={confirm} loading={busy} small style={{ flex: 2 }} />
              <Button title="Reject" variant="danger" onPress={reject} small style={{ flex: 1 }} />
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
