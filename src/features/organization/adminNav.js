import {
  Award,
  Banknote,
  BookOpen,
  FileText,
  GraduationCap,
  Home,
  Megaphone,
  MessageCircle,
  Settings,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
} from "lucide-react";

export const ADMIN_BASE = "/organization-dashboard/";

/** Sidebar groups; pages in the same group are tabs of one another. */
export const ADMIN_GROUPS = [
  { id: "overview", label: "Overview", icon: Home, tabs: [{ id: "overview", label: "Overview" }] },
  { id: "students", label: "Students", icon: GraduationCap, tabs: [{ id: "students", label: "Students" }] },
  { id: "teachers", label: "Teachers", icon: UserCheck, tabs: [{ id: "teachers", label: "Teachers" }] },
  { id: "classes", label: "Classes", icon: BookOpen, tabs: [{ id: "classes", label: "Classes" }] },
  { id: "materials", label: "Course materials", icon: FileText, tabs: [{ id: "materials", label: "Course materials" }] },
  {
    id: "academics",
    label: "Exams & results",
    icon: Award,
    tabs: [
      { id: "exams", label: "Exams" },
      { id: "question-bank", label: "Question bank" },
      { id: "results", label: "Results" },
      { id: "grading", label: "Grading" },
    ],
  },
  {
    id: "insights",
    label: "Reports",
    icon: TrendingUp,
    tabs: [
      { id: "analytics", label: "Analytics" },
      { id: "reports", label: "Reports" },
    ],
  },
  {
    id: "messages",
    label: "Messages",
    icon: MessageCircle,
    tabs: [
      { id: "messages", label: "Messages" },
      { id: "alerts", label: "Alerts" },
    ],
  },
  { id: "announcements", label: "Announcements", icon: Megaphone, tabs: [{ id: "announcements", label: "Announcements" }] },
  { id: "operations", label: "Operations", icon: SlidersHorizontal, tabs: [{ id: "operations", label: "Operations" }] },
  {
    id: "money",
    label: "Fees & billing",
    icon: Banknote,
    tabs: [
      { id: "fees", label: "School fees" },
      { id: "billing", label: "Subscription" },
    ],
  },
  // Tab id "profile" (the admin's own profile) keeps /organization-dashboard/profile;
  // "school-profile" is the school's logo and report card texts.
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    // Its own sidebar name, so it isn't confused with the header's gear
    // button, also named "Settings".
    ariaLabel: "Settings: My profile and School profile",
    tabs: [
      { id: "profile", label: "My profile" },
      { id: "school-profile", label: "School profile" },
    ],
  },
];
