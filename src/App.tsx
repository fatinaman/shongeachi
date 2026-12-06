/* Every screen and its address. The router uses the URL hash so the built file works without a server. */
import { useEffect, useRef, useState } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { MarbleBackground } from "./components/MarbleBackground";
import { SignInGate } from "./components/SignInGate";
import { FAMILY_ROLES } from "./data/rules";
import { setLangValue, type Lang } from "./i18n/lang";
import { LangContext } from "./i18n/LangToggle";
import { translate } from "./i18n/translate";
import { ButtonLink, Toast } from "./components/ui";
import { FamilyLayout } from "./layouts/FamilyLayout";
import { PublicLayout } from "./layouts/PublicLayout";
import { CardPage } from "./pages/family/CardPage";
import { CareDetail, CareList } from "./pages/family/Care";
import { CheckInPage } from "./pages/family/CheckIn";
import { Health, HealthSummary } from "./pages/family/Health";
import { Money } from "./pages/family/Money";
import { More } from "./pages/family/More";
import { FamilyProfilePage } from "./pages/family/Profile";
import { PlanPage } from "./pages/family/PlanPage";
import { Settings } from "./pages/family/Settings";
import { Today } from "./pages/family/Today";
import { VisitList, VisitReport } from "./pages/family/Visits";
import { EmergencyPage } from "./pages/public/EmergencyPage";
import { Book } from "./pages/public/Book";
import { Apply } from "./pages/public/Apply";
import { Landing } from "./pages/public/Landing";
import { SignIn, SignInLink } from "./pages/public/SignIn";
import { FamilyAccount, StaffAccount } from "./pages/shared/Account";
import { CareProfile } from "./pages/staff/CareProfile";
import { CareExpense, CareItems, CareLayout, CareSync, CareToday, CareVisit } from "./pages/staff/CareApp";
import { Desk } from "./pages/staff/Desk";
import { Office } from "./pages/staff/Office";
import { StoreProvider } from "./state/store";
import { ParentsPage } from "./pages/parents/ParentsPage";

const TITLES: [RegExp, string][] = [
  [/^\/$/, "Care for your parents in Dhaka"],
  [/^\/(join|book)/, "Book care for your parents"],
  [/^\/apply/, "Become a companion"],
  [/^\/signin/, "Sign in"],
  [/^\/(family\/)?account/, "Your account"],
  [/^\/care\/profile/, "Your profile"],
  [/^\/e\//, "Emergency information"],
  [/^\/parents/, "Parents' screen"],
  [/^\/family\/care\/./, "Care item"],
  [/^\/family\/care/, "Care items"],
  [/^\/family\/visits/, "Visits"],
  [/^\/family\/money/, "Money"],
  [/^\/family\/health/, "Health record"],
  [/^\/family\/checkin/, "Morning call"],
  [/^\/family\/card/, "Emergency card"],
  [/^\/family\/plan/, "Plan and billing"],
  [/^\/family\/settings/, "Family and privacy"],
  [/^\/family\/profile/, "Family profile"],
  [/^\/family\/more/, "More"],
  [/^\/family/, "Today"],
  [/^\/care/, "Care manager"],
  [/^\/desk/, "Desk"],
  [/^\/office/, "Office"],
];

/** On each new screen: set the tab title, go to the top and move focus to the heading. */
function OnNavigate({ lang }: { lang: Lang }) {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    const title = TITLES.find(([re]) => re.test(pathname))?.[1] ?? "Page not found";
    document.title = `${translate(title)} | Shongeachi`;
    if (previous.current === pathname) return;
    previous.current = pathname;
    window.scrollTo({ top: 0, behavior: "instant" });
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [pathname, lang]);
  return null;
}

function ToBook() {
  const { search } = useLocation();
  return <Navigate to={`/book${search}`} replace />;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 tabIndex={-1} className="display text-3xl">
        That page isn't here
      </h1>
      <p className="mt-2 mb-5">Check the address, or start again from the front page.</p>
      <ButtonLink to="/">Go to the front page</ButtonLink>
    </div>
  );
}

const LANG_KEY = "shongeachi-lang";

function savedLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

export function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  // Set before the screens below are built, so they come out in the chosen language.
  setLangValue(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* Blocked storage: the choice lasts until the page is reloaded. */
    }
  }, [lang]);

  return (
    <LangContext value={{ lang, setLang }}>
      <StoreProvider>
        <MarbleBackground />
        <HashRouter>
          <OnNavigate lang={lang} />
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<Landing />} />
              <Route path="book" element={<Book />} />
              {/* The old address of the booking form. */}
              <Route path="join" element={<ToBook />} />
              <Route path="apply" element={<Apply />} />
              <Route path="signin" element={<SignIn />} />
              <Route path="signin/link/:token" element={<SignInLink />} />
              <Route path="*" element={<NotFound />} />
            </Route>

            <Route path="e/:token" element={<EmergencyPage />} />
            <Route path="parents" element={<ParentsPage />} />

            <Route element={<SignInGate roles={FAMILY_ROLES} />}>
              <Route path="family" element={<FamilyLayout />}>
                <Route index element={<Today />} />
                <Route path="care" element={<CareList />} />
                <Route path="care/:id" element={<CareDetail />} />
                <Route path="visits" element={<VisitList />} />
                <Route path="visits/:id" element={<VisitReport />} />
                <Route path="money" element={<Money />} />
                <Route path="health" element={<Health />} />
                <Route path="health/summary/:elder" element={<HealthSummary />} />
                <Route path="checkin" element={<CheckInPage />} />
                <Route path="card" element={<CardPage />} />
                <Route path="plan" element={<PlanPage />} />
                <Route path="settings" element={<Settings />} />
                <Route path="profile" element={<FamilyProfilePage />} />
                <Route path="more" element={<More />} />
                <Route path="account" element={<FamilyAccount />} />
              </Route>
            </Route>

            <Route element={<SignInGate roles={["carer"]} />}>
              <Route path="care" element={<CareLayout />}>
                <Route index element={<CareToday />} />
                <Route path="visit" element={<CareVisit />} />
                <Route path="items" element={<CareItems />} />
                <Route path="expense" element={<CareExpense />} />
                <Route path="sync" element={<CareSync />} />
                <Route path="profile" element={<CareProfile />} />
              </Route>
            </Route>

            <Route element={<SignInGate roles={["desk"]} />}>
              <Route path="desk" element={<Desk />} />
            </Route>
            <Route element={<SignInGate roles={["lead", "admin"]} />}>
              <Route path="office" element={<Office />} />
            </Route>
            <Route element={<SignInGate roles={["desk", "lead", "admin"]} />}>
              <Route path="account" element={<StaffAccount />} />
            </Route>
          </Routes>
          <Toast />
        </HashRouter>
      </StoreProvider>
    </LangContext>
  );
}
