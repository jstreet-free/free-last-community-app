
export type UserRole = 'member' | 'team' | 'admin' | 'friend';
export type UserStatus = 'pending' | 'approved' | 'rejected';

export interface FriendProfile {
  mobileNumber: string;
  businessName?: string;
}

export interface AuthorizedCollector {
  name: string;
  mobile: string;
}

export interface HouseholdAdult {
  name: string;
  relationship: string; // e.g. Partner, Spouse, Grandparent, Aunt / Uncle, Older Sibling (18+), Other Adult
  mobile?: string;
  email?: string;
  ethnicity?: string;
  religion?: string;
  gender?: string;
  dietaryAllergies?: string;
  medicalConditions?: string;
  hasOwnAccount?: boolean; // Whether this adult has or needs their own individual login linked to household
  linkedUserId?: string; // If registered, their user ID
  linkedUserEmail?: string;
  accountStatus?: 'not_created' | 'linked' | 'invited';
}

export interface ChildProfile {
  name: string;
  dob: string;
  age: number;
  address?: string; // if they don't live with person completing form
  ownMobile?: string; // Secondary aged only
  ownEmail?: string;
  schoolCollege: string;
  dietaryAllergies: string;
  medicalConditions: string;
  medication: string;
  canSwim: boolean;
  swimDistance: string;
  medicalConsent: boolean; // emergency services permission
  mediaConsent: boolean; // photo/video consent
  canWalkHome?: boolean; // Secondary aged child walk home alone permission
  walkHomeOrCollected?: 'walk_home' | 'collected'; // 'can your secondary aged child walk home or will they be collected?'
  collectionPermissions?: string[]; // legacy list of names
  collectionContacts?: AuthorizedCollector[]; // up to 3 authorized collectors with name and emergency contact mobile
  ethnicity?: string;
  religion?: string;
  gender?: string;
}

export interface MemberProfile {
  registrationType?: 'family' | 'teenager' | 'friend' | 'individual' | 'adult';
  parentName?: string;
  familyName?: string; // for family
  dob?: string;
  age?: number;
  address?: string;
  postcode?: string;
  isFriendSignup?: boolean;
  parentEmail?: string;
  parentMobile?: string;
  livingWith?: string;
  ethnicity?: string;
  religion?: string;
  gender?: string;
  
  // Direct member contact info
  mobileNumber?: string;
  emergencyContactName?: string;
  emergencyContactMobile?: string;
  emergencyRelationship?: string;
  dietaryAllergies?: string;
  medicalConditions?: string;
  medication?: string;
  medicalConsent?: boolean;
  mediaConsent?: boolean;
  canSwim?: boolean;
  swimDistance?: string;

  // Other adults living in the house
  otherAdults?: HouseholdAdult[];
  householdAdults?: HouseholdAdult[];
  householdId?: string; // Household ID grouping family accounts (e.g. house_user123 or FAL-H-XXXXXX)
  householdRole?: 'primary' | 'adult' | 'teenager';
  primaryMemberId?: string;
  primaryMemberName?: string;
  linkedAdultAccounts?: {
    userId?: string;
    email: string;
    name: string;
    relationship: string;
    status: 'linked' | 'invited';
    linkedAt?: string;
  }[];

  // For Teenager mode
  teenagerDetails?: {
    name?: string;
    dob?: string;
    age?: number;
    ownMobile?: string;
    teenagerMobile?: string;
    ownEmail?: string;
    teenagerEmail?: string;
    schoolCollege?: string;
    dietaryAllergies?: string;
    medicalConditions?: string;
    medication?: string;
    canSwim?: boolean;
    swimDistance?: string;
    parentName?: string; // if under 18
    parentMobile?: string; // if under 18
    medicalConsent?: boolean;
    mediaConsent?: boolean;
    ethnicity?: string;
    religion?: string;
    gender?: string;
  };

  // For Family mode
  children?: ChildProfile[];
  
  dataConsent?: boolean; // general GDPR
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  profileComplete?: boolean;
  profile?: MemberProfile;
  status?: UserStatus;
  department?: string;
  registeredAt?: string;
  householdId?: string;
  householdRole?: 'primary' | 'adult' | 'teenager';
  primaryMemberId?: string;
  primaryMemberName?: string;
}

export interface SignupAttempt {
  id: string;
  email: string;
  role: UserRole;
  name?: string;
  mobile?: string;
  businessName?: string;
  attemptedAt: string;
  status: 'failed' | 'resolved' | 'orphaned_auth';
  errorCode?: string;
  errorMessage?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  notes?: string;
}

export type ActivityStatus = 'upcoming' | 'upcoming_bookable' | 'upcoming_not_bookable' | 'past' | string;

export interface Activity {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  capacity: number;
  bookedCount: number;
  category: 'youth' | 'community' | 'sports' | 'education';
  ageRange?: string; // e.g. "Ages 8-12", "Ages 11-16", "All Ages"
  frequency?: 'once' | 'weekly';
  flickrAlbumUrl?: string;
  status: ActivityStatus;
  imageUrl?: string;
  includesFood?: boolean;
  foodOptions?: string;
  sessionBookings?: { [dateStr: string]: number };
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
}

export const isActivityBookable = (activity?: { status?: string } | null): boolean => {
  if (!activity || !activity.status) return true;
  const s = activity.status.toLowerCase().trim();
  if (s === 'upcoming_not_bookable' || s.includes('not bookable') || s === 'past') {
    return false;
  }
  return s === 'upcoming' || s === 'upcoming_bookable' || s.includes('bookable');
};

export const isActivityUpcoming = (activity?: { status?: string } | null): boolean => {
  if (!activity || !activity.status) return true;
  const s = activity.status.toLowerCase().trim();
  if (s === 'past') return false;
  return s.startsWith('upcoming') || s.includes('bookable') || s.includes('not bookable');
};

export const getActivityDisplayStatus = (status?: string): 'Upcoming (Bookable)' | 'Upcoming (Not Bookable)' | 'Past' => {
  if (!status) return 'Upcoming (Bookable)';
  const s = status.toLowerCase().trim();
  if (s === 'past') return 'Past';
  if (s === 'upcoming_not_bookable' || s.includes('not bookable')) {
    return 'Upcoming (Not Bookable)';
  }
  return 'Upcoming (Bookable)';
};

export interface TeamLog {
  id: string;
  teamMemberId: string;
  teamMemberName: string;
  date: string;
  hours: number;
  sessionName: string;
  category: string;
  description: string;
  attendeesCount: number;
  outcome: string;
}

export interface MoodLog {
  id: string;
  memberId: string;
  memberName: string;
  memberPhone?: string;
  memberEmail?: string;
  date: string;
  emotion: string;
  impactText: string;
  aiResponse?: string;
  isUrgent?: boolean;
  staffResponse?: string;
  staffRespondedAt?: string;
  staffRespondedBy?: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  date: string;
  author: string;
  category: 'News' | 'Update' | 'Event';
}

export interface Partner {
  id: string;
  name: string;
  logo: string;
  description: string;
  details?: string;
  website?: string;
  stats?: { label: string; value: string }[];
  order?: number;
}

export interface ImpactStory {
  id: string;
  partnerName: string;
  title: string;
  content: string;
  image: string;
}

export interface InquiryReply {
  id?: string;
  sender: 'member' | 'admin';
  senderName: string;
  message: string;
  timestamp: string;
}

export interface Inquiry {
  id: string;
  name: string;
  email?: string;
  mobile: string;
  message: string;
  type: string;
  timestamp: any;
  status: 'new' | 'read' | 'contacted' | 'replied';
  targetEmail: string;
  userId?: string;
  reply?: string;
  repliedAt?: any;
  repliedBy?: string;
  replies?: InquiryReply[];
}

export interface MailLog {
  id: string;
  to: string | string[];
  createdAt?: string; // ISO time the app queued the email
  type?: 'booking-confirmation' | 'booking-cancellation' | 'booking-waitlist'; // member booking emails, kept out of the Mail Monitor
  message: {
    subject: string;
    text: string;
    html: string;
  };
  delivery?: {
    attempts: number;
    endTime: any;
    error: string | null;
    leaseExpireTime: any;
    startTime: any;
    state: 'SUCCESS' | 'ERROR' | 'PROCESSING' | 'PENDING';
    info?: {
      messageId: string;
      accepted: string[];
      rejected: string[];
      pending: string[];
      response: string;
    }
  };
  status?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  replyTo?: string;
}

export interface Booking {
  id: string;
  bookerName: string;
  participantName: string;
  bookerMobile: string;
  bookingDate: any;
  sessionTitle: string;
  sessionDate: string;
  sessionTime: string;
  sessionId: string;
  userId: string;
  attended?: boolean | null;
  status?: 'booked' | 'cancelled';
  foodChoice?: string;
  foodConflictConfirmed?: boolean;
  foodConflictWarningRaised?: boolean;
  cancelledReason?: 'over_capacity';
}

// A place in the queue for a session date that was full when the person tried to book.
export interface WaitlistEntry {
  id: string;
  sessionId: string;
  sessionTitle: string;
  sessionDate: string;
  sessionTime: string;
  participantName: string;
  userId: string;
  bookerName: string;
  bookerEmail: string;
  bookerMobile: string;
  foodChoice?: string;
  foodConflictConfirmed?: boolean;
  joinedAt: any;
  status: 'waiting' | 'promoted';
  // Set when the person was moved here because their booking was made after the session was already full.
  fromOverCapacity?: boolean;
}

export interface GalleryAlbum {
  id: string;
  title: string;
  description: string;
  date: string;
  category: 'youth' | 'community' | 'sports' | 'education';
  flickrAlbumUrl: string;
  imageUrl?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt?: string;
}

export interface CaseStudyRequest {
  id: string;
  title: string;
  prompt: string;
  date: string;
  isActive: boolean;
  creatorId: string;
}

export interface CaseStudy {
  id: string;
  requestId: string;
  requestTitle: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  content: string;
  date: string;
  status: 'approved' | 'pending';
  category?: string;
  aiSummary?: string;
  sentimentScore?: number;
}

export interface NewsletterSubscriber {
  id: string;
  name: string;
  email: string;
  subscribedAt: any;
}

export interface Newsletter {
  id: string;
  title: string;
  content: string;
  imageUrl?: string;
  videoUrl?: string;
  links?: { title: string; url: string }[];
  sentAt: any;
  recipientCount: number;
}

export interface FriendNeed {
  id: string;
  title: string;
  description: string;
  category: 'volunteers' | 'resources' | 'finance' | 'events' | 'sponsorship';
  date: string;
  sentStatus: 'draft' | 'sent';
  sentAt?: any;
}

export interface FriendOffer {
  id: string;
  friendName: string;
  friendEmail: string;
  friendMobile: string;
  businessName?: string;
  category: 'volunteering' | 'resources' | 'equipment' | 'sale-items' | 'money' | 'sponsorship' | 'other';
  description: string;
  date: string;
  status: 'pending' | 'accepted' | 'declined';
}

export interface YouTubeVideo {
  id: string;
  title: string;
  url: string;
  description?: string;
  addedAt: string;
}

export interface AdminWarning {
  id: string;
  type: 'member_registration_blocked' | 'food_allergy_conflict';
  title: string;
  message: string;
  personName: string;
  userEmail: string;
  details?: any;
  timestamp: string;
}

export interface AppVisitSession {
  timestamp: string;
  role: UserRole | 'public';
  userName?: string;
  userEmail?: string;
  page: string;
}

export interface DailyAppStats {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  totalVisits: number;
  uniqueVisitors: number;
  roleBreakdown: {
    member: number;
    team: number;
    friend: number;
    admin: number;
    public: number;
  };
  pageViews: {
    [pageName: string]: number;
  };
  recentSessions?: AppVisitSession[];
  lastActive?: string;
}


