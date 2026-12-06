/*
  A family account with no family open yet: someone who has just booked, or a member not yet
  added to a family. Shows the booking and what happens next.
*/
import { useEffect } from "react";
import { Link } from "react-router";
import { Logo } from "../../components/Logo";
import { SignOutButton } from "../../components/SignOutButton";
import { ButtonLink, Panel, PanelHeader } from "../../components/ui";
import { VISIT_LENGTHS } from "../../data/booking";
import { PLANS } from "../../data/plans";
import { LangToggle } from "../../i18n/LangToggle";
import { translate } from "../../i18n/translate";
import { dayLong, dhakaStamp, time } from "../../lib/format";
import { useStore } from "../../state/store";

export function BookingStatus() {
  const { state, user, demo } = useStore();
  const booking = state.bookings[0];
  // After the app's own title for the route, which would say "Today".
  useEffect(() => queueMicrotask(() => void (document.title = `${translate("Your booking")} | Shongeachi`)));

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-cream/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <LangToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 tabIndex={-1} className="display text-3xl">
          {booking ? (booking.status === "declined" ? "We can't take your booking" : "Your booking") : `Welcome, ${user?.name.split(" ")[0] ?? ""}`}
        </h1>

        {!booking && (
          <Panel as="div" className="mt-4 p-5">
            <p>Your account is not part of a family yet. Ask the family's owner to invite you, or book care for your parents.</p>
            <ButtonLink to="/book" className="mt-4">
              Book care for your parents
            </ButtonLink>
          </Panel>
        )}

        {booking && booking.status === "requested" && (
          <>
            <p className="mt-2">
              {`Thank you. Your reference is ${booking.ref}. The office is choosing a care manager for ${booking.data.amma.name} and ${booking.data.abba.name}, and will confirm the first visit within a working day.`}
            </p>
            {demo && <p className="mt-1 text-sm text-mauve">Prototype: sign in as the administrator and open Office, Bookings, to confirm it.</p>}
            <ol className="mt-5 space-y-3">
              {[
                ["Booking received", "Your details and your parents' needs are with the office."],
                ["We choose your care manager", "Close to your parents, with room in their week, and trained for what your parents need."],
                ["First visit confirmed", "We email you the day, time and your care manager's name. This page becomes your family's page."],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-3">
                  <span
                    className={`tnum grid size-8 shrink-0 place-items-center rounded-full font-bold ${i === 0 ? "bg-plum text-cream" : "bg-sand-deep text-mauve"}`}
                  >
                    {i + 1}
                  </span>
                  <span>
                    <span className="block font-bold">{title}</span>
                    <span className="block text-sm">{body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}

        {booking && booking.status === "declined" && (
          <Panel as="div" className="mt-4 p-5">
            <p>{booking.note}</p>
            <p className="mt-2 text-sm text-mauve">Call the desk if you would like to talk about it.</p>
          </Panel>
        )}

        {booking && (
          <Panel className="mt-6">
            <PanelHeader title="What you told us" />
            <dl className="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 px-4 pb-5 text-sm sm:px-6">
              <dt className="text-mauve">Plan</dt>
              <dd>{PLANS.find((p) => p.id === booking.data.plan)?.name}</dd>
              <dt className="text-mauve">Home</dt>
              <dd>{`${booking.data.home}, ${booking.data.area}`}</dd>
              <dt className="text-mauve">Mother</dt>
              <dd>{`${booking.data.amma.name}, ${booking.data.amma.age}`}</dd>
              <dt className="text-mauve">Father</dt>
              <dd>{`${booking.data.abba.name}, ${booking.data.abba.age}`}</dd>
              <dt className="text-mauve">Visits</dt>
              <dd>{VISIT_LENGTHS.find((v) => v.id === booking.data.visitLength)?.label}</dd>
              <dt className="text-mauve">First visit asked for</dt>
              <dd>{`${dayLong(booking.data.firstVisit)}, ${booking.data.timeOfDay}`}</dd>
              {booking.specialised && (
                <>
                  <dt className="text-mauve">Companion</dt>
                  <dd>Specialised, trained for your parents' needs</dd>
                </>
              )}
              {booking.status === "confirmed" && (
                <>
                  <dt className="text-mauve">Confirmed</dt>
                  <dd>{`${dayLong(booking.visit)} at ${time(dhakaStamp(booking.visit))}, with ${booking.carer}`}</dd>
                </>
              )}
            </dl>
          </Panel>
        )}
      </main>
    </div>
  );
}
