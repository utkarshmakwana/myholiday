import React from 'react';
// Phase screens
import { SplashScreen, OnboardingScreen } from './intro';
import { LoginScreen, OtpScreen, RegisterScreen, VerifyMemberScreen, PinLoginScreen, RecoveryScreen } from './auth';
// Tabs + stack screens
import { HomeScreen, NotificationsScreen } from './home';
import { ExploreScreen, DestinationDetailScreen, ResortListScreen, ResortDetailScreen, WishlistScreen, RecentlyViewedScreen, TravelGuideScreen } from './explore';
import { OffersScreen, OfferDetailScreen } from './offers';
import { BookingScreen, BookingSuccessScreen } from './booking';
import { HolidaysScreen, BookingDetailScreen, FeedbackScreen } from './holidays';
import { AdminScreen } from './admin';
import {
  MembershipScreen,
  MembershipCardScreen,
  MembershipDetailsScreen,
  BenefitsScreen,
  EntitlementsScreen,
  DocumentsScreen,
  RenewalScreen,
  UpgradeScreen,
} from './membership';
import { FamilyScreen, AddFamilyScreen } from './family';
import { PaymentsScreen } from './payments';
import {
  ProfileScreen,
  EditProfileScreen,
  SecurityScreen,
  ChangeMobileScreen,
  NotificationPrefsScreen,
  LanguageScreen,
  PrivacySettingsScreen,
  ReferralScreen,
  AppUpdatesScreen,
  LegalScreen,
} from './profile';
import { SupportScreen, NewTicketScreen, TicketDetailScreen, FaqScreen } from './support';

export type ScreenProps = { params?: any };
type C = React.ComponentType<ScreenProps>;

export { SplashScreen, OnboardingScreen };

/** Root screens for each bottom tab. */
export const TAB_SCREENS: Record<string, C> = {
  home: HomeScreen,
  explore: ExploreScreen,
  holidays: HolidaysScreen,
  membership: MembershipScreen,
  profile: ProfileScreen,
};

/** Screens reachable during the auth phase (first entry is the root). */
export const AUTH_SCREENS: Record<string, C> = {
  Login: LoginScreen,
  Otp: OtpScreen,
  Register: RegisterScreen,
  VerifyMember: VerifyMemberScreen,
  PinLogin: PinLoginScreen,
  Recovery: RecoveryScreen,
  Legal: LegalScreen,
  Support: SupportScreen,
  Faq: FaqScreen,
};

/** Screens pushed on top of the tabs once signed in. */
export const STACK_SCREENS: Record<string, C> = {
  Notifications: NotificationsScreen,
  DestinationDetail: DestinationDetailScreen,
  ResortList: ResortListScreen,
  ResortDetail: ResortDetailScreen,
  Wishlist: WishlistScreen,
  RecentlyViewed: RecentlyViewedScreen,
  TravelGuide: TravelGuideScreen,
  Offers: OffersScreen,
  OfferDetail: OfferDetailScreen,
  Booking: BookingScreen,
  BookingSuccess: BookingSuccessScreen,
  BookingDetail: BookingDetailScreen,
  Feedback: FeedbackScreen,
  Admin: AdminScreen,
  MembershipCard: MembershipCardScreen,
  MembershipDetails: MembershipDetailsScreen,
  Benefits: BenefitsScreen,
  Entitlements: EntitlementsScreen,
  Documents: DocumentsScreen,
  Renewal: RenewalScreen,
  Upgrade: UpgradeScreen,
  Family: FamilyScreen,
  AddFamily: AddFamilyScreen,
  Payments: PaymentsScreen,
  EditProfile: EditProfileScreen,
  Security: SecurityScreen,
  ChangeMobile: ChangeMobileScreen,
  NotificationPrefs: NotificationPrefsScreen,
  Language: LanguageScreen,
  PrivacySettings: PrivacySettingsScreen,
  Referral: ReferralScreen,
  AppUpdates: AppUpdatesScreen,
  Legal: LegalScreen,
  Support: SupportScreen,
  NewTicket: NewTicketScreen,
  TicketDetail: TicketDetailScreen,
  Faq: FaqScreen,
  LinkMembership: VerifyMemberScreen,
  // OTP is needed after sign-in too: change mobile number and link membership
  Otp: OtpScreen,
};
