import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ToastProvider } from '@/components/ui/Toast';
import { MemberProvider } from '@/features/member/MemberContext';
import { MemberPage, SignInPage } from '@/features/member/MemberPage';
import { LeaderProvider } from '@/features/leader/LeaderContext';
import { LeaderLayout } from '@/features/leader/LeaderLayout';
import { PastoralPage } from '@/features/leader/pastoral/PastoralPage';
import { ReminderPage } from '@/features/leader/reminder/ReminderPage';
import { SchedulePage } from '@/features/leader/pages/SchedulePage';
import { AvailabilityPage } from '@/features/leader/pages/AvailabilityPage';
import { AttendancePage } from '@/features/leader/pages/AttendancePage';
import { StatsPage } from '@/features/leader/pages/StatsPage';
import { ProfilePage } from '@/features/leader/pages/ProfilePage';
import { GuidesPage } from '@/features/leader/pages/GuidesPage';
import { VolunteersPage } from '@/features/leader/pages/VolunteersPage';
import { RolesPage } from '@/features/leader/pages/RolesPage';
import { PeoplePage } from '@/features/leader/pages/PeoplePage';
import { GrowthPage } from '@/features/leader/pages/GrowthPage';
import { FollowUpPage } from '@/features/leader/pages/FollowUpPage';
import { DirectoryPage } from '@/features/leader/pages/DirectoryPage';
import { CellsPage } from '@/features/leader/pages/CellsPage';
import { LeadPage } from '@/features/member/LeadPage';
import { RoomsPage } from '@/features/cells/SpacePage';
import { FinancePage, GivingPage } from '@/features/member/GivingPages';
import { ActivityPage } from '@/features/leader/pages/ActivityPage';
import { LeaderFamiliesPage } from '@/features/leader/pages/LeaderFamiliesPage';
import { ServicesPage } from '@/features/leader/pages/ServicesPage';
import { ProfilePage as MyProfilePage } from '@/features/member/ProfilePage';
import { EventsPage } from '@/features/member/ChurchHome';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { RollPage } from '@/features/member/RollPage';
import { ShirtsPage } from '@/features/leader/pages/ShirtsPage';
import { ChurchSettingsPage } from '@/features/leader/pages/ChurchSettingsPage';
import { ParentPage } from '@/features/kids/parent/ParentPage';
import { KidsLayout } from '@/features/kids/staff/KidsLayout';
import { TodayPage } from '@/features/kids/staff/pages/TodayPage';
import { KidsSchedulePage } from '@/features/kids/staff/pages/SchedulePage';
import { MaterialsPage } from '@/features/kids/staff/pages/MaterialsPage';
import { DeskPage } from '@/features/kids/staff/pages/DeskPage';
import { StationPage } from '@/features/kids/staff/pages/StationPage';
import { KidsAttendancePage } from '@/features/kids/staff/pages/AttendancePage';
import { FamiliesPage } from '@/features/kids/staff/pages/FamiliesPage';
import { MessagesPage } from '@/features/kids/staff/pages/MessagesPage';
import { StaffPage } from '@/features/kids/staff/pages/StaffPage';
import { SetupPage } from '@/features/kids/staff/pages/SetupPage';
import { BandLayout } from '@/features/band/BandLayout';
import { SetsPage } from '@/features/band/pages/SetsPage';
import { SongsPage } from '@/features/band/pages/SongsPage';
import { MembersPage } from '@/features/band/pages/MembersPage';
import { DiaconadoPage } from '@/features/diaconado/DiaconadoPage';
import { StationsPage } from '@/features/kids/stations/StationsPage';
import { KioskStation } from '@/features/kids/stations/KioskStation';
import { DeskStation, PickupStation, PrintStation } from '@/features/kids/stations/StaffedStations';
import { BoardStation, LivePage } from '@/features/kids/stations/BoardStation';
import { PrivacyPage, TermsPage } from '@/features/legal/LegalPages';
import { SmsPage } from '@/features/legal/SmsPage';
import { MyChurchesPage } from '@/features/account/AccountPages';
import { StartChurchPage } from '@/features/account/StartChurchPage';
import { OwnerPage } from '@/features/account/OwnerPage';

// Back from an email sign-in link on any page: finish signing in on the one sign-in page.
if (/access_token=|error_description=/.test(location.hash) && location.pathname !== '/signin') location.replace('/signin' + location.hash);
import { SiteFooter } from '@/components/SiteFooter';
import { SiteNav } from '@/components/SiteNav';
import { BottomNav, TopNav } from '@/components/layout/AppShell';

// Links shared before the move to React used #leader, #parent, #kids and #band. Send them to the new pages.
const OLD = { '#leader': '/leader', '#parent': '/parent', '#kids': '/kids', '#band': '/band', '#diaconado': '/diaconado' } as Record<string, string>;
if (OLD[location.hash]) history.replaceState(null, '', OLD[location.hash]);

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <MemberProvider>
          <SiteNav />
          <TopNav />
          <Routes>
            <Route path="/" element={<MemberPage />} />
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/roll" element={<RollPage />} />
            <Route path="/profile" element={<MyProfilePage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/leading/:tab?" element={<LeadPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/giving" element={<GivingPage />} />
            <Route path="/finance" element={<FinancePage />} />
            <Route path="/leader" element={<LeaderProvider><LeaderLayout /></LeaderProvider>}>
              <Route index element={<Navigate to="schedule" replace />} />
              <Route path="pastoral" element={<PastoralPage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="availability" element={<AvailabilityPage />} />
              <Route path="reminder" element={<ReminderPage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="profiles/:id?" element={<ProfilePage />} />
              <Route path="guides" element={<GuidesPage />} />
              <Route path="volunteers/:id?" element={<VolunteersPage />} />
              <Route path="roles" element={<RolesPage />} />
              <Route path="people" element={<PeoplePage />} />
              <Route path="growth" element={<GrowthPage />} />
              <Route path="followup" element={<FollowUpPage />} />
              <Route path="directory" element={<DirectoryPage />} />
              <Route path="cells" element={<CellsPage />} />
              <Route path="activity" element={<ActivityPage />} />
              <Route path="families" element={<LeaderFamiliesPage />} />
              <Route path="services" element={<ServicesPage />} />
              <Route path="shirts" element={<ShirtsPage />} />
              <Route path="church" element={<ChurchSettingsPage />} />
            </Route>
            <Route path="/parent" element={<ParentPage />} />
            <Route path="/kids" element={<KidsLayout />}>
              <Route index element={<Navigate to="today" replace />} />
              <Route path="today" element={<TodayPage />} />
              <Route path="schedule" element={<KidsSchedulePage />} />
              <Route path="materials" element={<MaterialsPage />} />
              <Route path="stations" element={<StationsPage />} />
              <Route path="live" element={<LivePage />} />
              <Route path="desk" element={<DeskPage />} />
              <Route path="station" element={<StationPage />} />
              <Route path="attendance" element={<KidsAttendancePage />} />
              <Route path="families/:id?" element={<FamiliesPage />} />
              <Route path="messages/:fid?" element={<MessagesPage />} />
              <Route path="staff" element={<StaffPage />} />
              <Route path="plan" element={<KidsSchedulePage edit />} />
              <Route path="setup" element={<SetupPage />} />
            </Route>
            {/* Full-screen stations for check-in devices. */}
            <Route path="/station/kiosk" element={<KioskStation />} />
            <Route path="/station/desk" element={<DeskStation />} />
            <Route path="/station/pickup" element={<PickupStation />} />
            <Route path="/station/print" element={<PrintStation />} />
            <Route path="/station/board" element={<BoardStation />} />
            <Route path="/band" element={<BandLayout />}>
              <Route index element={<Navigate to="sets" replace />} />
              <Route path="sets" element={<SetsPage />} />
              <Route path="songs" element={<SongsPage />} />
              <Route path="members" element={<MembersPage />} />
            </Route>
            <Route path="/diaconado" element={<LeaderProvider><LeaderLayout ministry="diaconado" /></LeaderProvider>}>
              <Route index element={<DiaconadoPage />} />
            </Route>
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/sms" element={<SmsPage />} />
            <Route path="/join" element={<Navigate to="/signin" replace />} />
            <Route path="/churches" element={<MyChurchesPage />} />
            <Route path="/find-church" element={<Navigate to="/churches" replace />} />
            <Route path="/start" element={<StartChurchPage />} />
            <Route path="/owner" element={<OwnerPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <SiteFooter />
          <BottomNav />
        </MemberProvider>
      </BrowserRouter>
    </ToastProvider>
  );
}
