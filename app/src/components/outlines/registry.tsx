// Every page of the app is here once: with the outline it shows while it waits for its first read, or
// with the reason why it needs none. A page in neither list fails outlines.test.tsx. The key is the
// page's file under src/app; an outline's key is what a screen reader hears after "Loading".
import type { ReactElement } from 'react';

import {
  BlockedOutline,
  DeleteAccountOutline,
  DeleteConfirmOutline,
  NotificationsOutline,
  ProfileOutline,
  SignInsOutline,
} from './account';
import { CafePageOutline, CafeSheetOutline, ReviewsOutline } from './cafe';
import { ChatOutline, ChatsOutline } from './chats';
import { CommunitiesOutline, CommunityOutline, MostVisitedOutline } from './communities';
import { EventOutline } from './event';
import {
  CommunityRequestOutline,
  CommunitySettingsOutline,
  ReportCommunityOutline,
  SubmitCommunityOutline,
} from './communityForms';
import { StaffListOutline } from './counter';
import { MarkOutline, ScannerOutline } from './door';
import { MapCardOutline, RankedListOutline, SearchOutline } from './explore';
import { AddFriendOutline, FriendCodeOutline, FriendsOutline, ShareOutline } from './friends';
import {
  HangoutFormOutline,
  HangoutOutline,
  HangoutReportOutline,
  HangoutsOutline,
  RequestsOutline,
} from './hangouts';
import { HangoutNowOutline, HangoutOnOutline } from './hangoutNow';
import { HomeOutline } from './home';
import {
  AnnounceOutline,
  ApproveOutline,
  ChangeEventOutline,
  EditPageOutline,
  ManageEventOutline,
  OrganiserEventsOutline,
  PostEventOutline,
} from './organiser';
import { PaymentsOutline, PayOutline, PriceOutline } from './payments';
import {
  CafeLookOutline,
  EventRequestOutline,
  ManageCafeOutline,
  OwnerCounterOutline,
  OwnerReportOutline,
  OwnerReviewsOutline,
  ReplyOutline,
} from './owner';
import { PassOutline, RedeemOutline } from './pass';
import {
  AnswerOutline,
  EditYourPageOutline,
  PersonOutline,
  PromptsOutline,
  ReportPersonOutline,
  YourPageOutline,
} from './people';
import { ReportReviewOutline, WriteReviewOutline } from './reviewForms';
import {
  ChallengeOutline,
  ChallengesOutline,
  PastSeasonsOutline,
  PeopleOutline,
  SeasonResultOutline,
} from './season';
import { RoleLinkOutline } from './signIn';
import { TicketOutline } from './ticket';
import { VerifyOutline } from './verify';
import { CardOutline, RewardOutline, WalletOutline } from './wallet';

const back = () => {};

export const OUTLINES: Record<string, Record<string, () => ReactElement>> = {
  '(tabs)/home': { Home: () => <HomeOutline /> },
  '(tabs)/explore/index': {
    'the map': () => <MapCardOutline />,
    'the café': () => <CafeSheetOutline most={320} />,
  },
  '(tabs)/explore/list': {
    'the cafés': () => <RankedListOutline />,
    'what you can search': () => <SearchOutline />,
  },
  '(tabs)/explore/cafe/[id]': { 'the café': () => <CafePageOutline onBack={back} /> },
  '(tabs)/explore/reviews/[id]': { 'the reviews': () => <ReviewsOutline /> },
  '(tabs)/wallet/index': { 'your punch cards': () => <WalletOutline /> },
  '(tabs)/wallet/[cafe]/index': { 'your card': () => <CardOutline onBack={back} /> },
  '(tabs)/wallet/[cafe]/reward': { 'your reward': () => <RewardOutline onBack={back} /> },
  '(tabs)/communities/index': { communities: () => <CommunitiesOutline /> },
  '(tabs)/communities/[id]/index': { 'the community': () => <CommunityOutline /> },
  '(tabs)/communities/most-visited': {
    'the most visited communities': () => <MostVisitedOutline />,
  },
  '(tabs)/hangouts': { hangouts: () => <HangoutsOutline /> },
  '(tabs)/leaderboard/index': {
    'the leaderboard': () => <PeopleOutline />,
    'your challenges': () => <ChallengesOutline />,
  },
  '(tabs)/leaderboard/challenge/[id]': { 'the challenge': () => <ChallengeOutline /> },
  '(tabs)/leaderboard/seasons': { 'your past seasons': () => <PastSeasonsOutline /> },
  'leaderboard/result/[id]': { 'your season': () => <SeasonResultOutline /> },
  'check-in': { 'your code': () => <PassOutline onClose={back} /> },
  redeem: { 'your reward': () => <RedeemOutline onClose={back} /> },
  'communities/event/[id]': { 'the event': () => <EventOutline /> },
  'communities/ticket/[id]': { 'your ticket': () => <TicketOutline onClose={() => {}} /> },
  'communities/pay/[id]': { 'your payment': () => <PayOutline /> },
  'communities/[id]/settings': {
    'your settings': () => <CommunitySettingsOutline pushes />,
  },
  'communities/report': { 'the report': () => <ReportCommunityOutline /> },
  'communities/request': { 'your request': () => <CommunityRequestOutline /> },
  'communities/submit': { 'your community': () => <SubmitCommunityOutline /> },
  'organiser/[communityId]/index': { 'your events': () => <OrganiserEventsOutline /> },
  'organiser/[communityId]/edit': { 'your page': () => <EditPageOutline /> },
  'organiser/[communityId]/announce': { 'your announcement': () => <AnnounceOutline /> },
  'organiser/[communityId]/post': { 'your new event': () => <PostEventOutline /> },
  'organiser/[communityId]/event/[eventId]/index': {
    'your event': () => <ManageEventOutline />,
  },
  'organiser/[communityId]/event/[eventId]/change': {
    'the event details': () => <ChangeEventOutline />,
  },
  'organiser/[communityId]/event/[eventId]/scan': { 'the scanner': () => <ScannerOutline /> },
  'organiser/[communityId]/event/[eventId]/mark': { 'your guests': () => <MarkOutline /> },
  'organiser/[communityId]/event/[eventId]/price': { 'the price': () => <PriceOutline /> },
  'organiser/[communityId]/event/[eventId]/payments': { payments: () => <PaymentsOutline /> },
  'organiser/[communityId]/event/[eventId]/requests': {
    'who wants to join': () => <ApproveOutline />,
  },
  'owner/[cafeId]/index': { 'Manage café': () => <ManageCafeOutline onBack={back} /> },
  'owner/[cafeId]/counter': { 'the counter phone': () => <OwnerCounterOutline /> },
  'owner/[cafeId]/look': { "the café's look": () => <CafeLookOutline /> },
  'owner/[cafeId]/request/[eventId]': { 'the request': () => <EventRequestOutline /> },
  'owner/[cafeId]/reviews/index': { 'your reviews': () => <OwnerReviewsOutline /> },
  'owner/[cafeId]/reviews/[reviewId]/reply': { 'the review': () => <ReplyOutline /> },
  'owner/[cafeId]/reviews/[reviewId]/report': {
    'the review to report': () => <OwnerReportOutline />,
  },
  profile: { 'your settings': () => <ProfileOutline /> },
  'profile/blocked': { 'who you blocked': () => <BlockedOutline /> },
  'profile/delete/index': { 'what you have': () => <DeleteAccountOutline /> },
  'profile/delete/confirm': { 'which sign-in to use': () => <DeleteConfirmOutline /> },
  'profile/sign-ins': { 'how you sign in': () => <SignInsOutline /> },
  'profile/page/index': { 'your page': () => <YourPageOutline /> },
  'profile/page/edit': { 'your page': () => <EditYourPageOutline /> },
  'profile/page/prompt': { 'the prompts': () => <PromptsOutline /> },
  'profile/page/answer': { 'your answer': () => <AnswerOutline /> },
  notifications: { 'your notifications': () => <NotificationsOutline /> },
  'person/[id]/index': { 'the page': () => <PersonOutline /> },
  'person/[id]/report': { 'the report': () => <ReportPersonOutline /> },
  'hangouts/now': { 'your hangout': () => <HangoutNowOutline /> },
  'hangouts/start': { 'your new hangout': () => <HangoutFormOutline /> },
  'hangouts/[id]/index': {
    'the hangout': () => <HangoutOutline />,
    'the hangout that is on': () => <HangoutOnOutline />,
  },
  'hangouts/[id]/requests': { 'who asked to join': () => <RequestsOutline /> },
  'hangouts/[id]/change': { 'your hangout': () => <HangoutFormOutline change /> },
  'hangouts/[id]/report': { 'what you can report': () => <HangoutReportOutline /> },
  verify: { 'your check': () => <VerifyOutline /> },
  'friends/index': { 'your friends': () => <FriendsOutline /> },
  'friends/code': { 'your friend code': () => <FriendCodeOutline /> },
  'chats/index': { 'your messages': () => <ChatsOutline /> },
  'chats/[id]': { 'the chat': () => <ChatOutline /> },
  'f/[code]': { 'your friend': () => <AddFriendOutline /> },
  'share-punches/[visit]': { 'your order': () => <ShareOutline /> },
  'write-review/[id]': { 'your review': () => <WriteReviewOutline onClose={back} /> },
  'report-review/[id]': { 'the review to report': () => <ReportReviewOutline onClose={back} /> },
  'l/[code]': { 'your link': () => <RoleLinkOutline /> },
  counter: { 'the staff list': () => <StaffListOutline /> },
};

const NOTHING_READ = 'It reads nothing: it shows whole at once.';
const SENT = 'It says that something was sent, and knows that already.';
const SIGN_IN = 'A step of signing in: it reads for a moment and goes on by itself.';

export const NO_OUTLINE: Record<string, string> = {
  '(tabs)/index': 'It is no screen: it leads to Explore.',
  'ask-location': NOTHING_READ,
  'ask-notifications': NOTHING_READ,
  '+native-intent': 'It shows nothing: it sorts the links that open the app.',
  '+not-found': 'It goes on to Home at once.',
  'counter-setup': NOTHING_READ,
  'friends/scan':
    'It opens on the camera. While a code is on its way it shows AddingFriend, as f/[code] does.',
  'i/[code]': 'A link that goes on to its invite.',
  'l/index': NOTHING_READ,
  'chats/report/[message]': 'It shows the message the chat has already.',
  'communities/submitted': SENT,
  'organiser/[communityId]/posted': SENT,
  'profile/delete/code': 'The code was sent before it opens: it shows whole at once.',
  'profile/delete/done': SENT,
  'profile/help': NOTHING_READ,
  'profile/page/photo': 'It shows a photo from the phone.',
  'sign-in/code': SIGN_IN,
  'sign-in/email': SIGN_IN,
  'sign-in/index': SIGN_IN,
  'sign-in/invite': SIGN_IN,
  'sign-in/landing': SIGN_IN,
  'sign-in/name': SIGN_IN,
  'sign-in/phone': SIGN_IN,
  'sign-in/terms': SIGN_IN,
  'sign-in/welcome': SIGN_IN,
  gallery: 'For the people who build the app.',
  preview: 'For the people who build the app.',
  'not-built': NOTHING_READ,
};
