import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ToastProvider } from '@/components/ui/Toast';
import { MemberProvider } from '@/features/member/MemberContext';
import { MemberPage } from '@/features/member/MemberPage';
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
import { ShirtsPage } from '@/features/leader/pages/ShirtsPage';

// Links shared before the move to React used /#leader for the dashboard.
if (location.hash === '#leader') history.replaceState(null, '', '/leader');

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <MemberProvider>
          <Routes>
            <Route path="/" element={<MemberPage />} />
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
              <Route path="shirts" element={<ShirtsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MemberProvider>
      </BrowserRouter>
    </ToastProvider>
  );
}
