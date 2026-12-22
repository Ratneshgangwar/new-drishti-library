import { createPortal } from "react-dom";
import { LanguageSwitch } from "../language/LanguageBar";
import Community from "./community/Community";
import { Reviews } from "./feedback/Feedback";
import SeatOverview from "./SeatOverview";
import { plans, shifts } from "./seatPlans";
import { PublicBoard } from "./updates/Updates";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/useAuth";
import { Link, Navigate, useLocation } from "react-router-dom";
import "./home-session.css";
import "./home-motion.css";

const images = {
  readingRoom:
    "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1800&q=85",
  shelves:
    "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1800&q=85",
  books:
    "https://images.unsplash.com/photo-1495446815901-a7297e633e8d?auto=format&fit=crop&w=1800&q=85",
  about:
    "https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=1100&q=85",
};

const slides = [
  {
    image: images.readingRoom,
    label: "NEW DRISHTI LIBRARY",
    title: "Your dreams deserve a place to grow.",
    text: `A quiet desk, an open notebook and a little time of your own. Find your study seat at New Drishti Library, with monthly plans starting at ${plans[0].price}.`,
  },
  {
    image: images.shelves,
    label: "THREE YEARS AND COUNTING",
    title: "A familiar place to do your best work.",
    text: "For more than three years, students have come to New Drishti for a peaceful environment where they can read a difficult chapter, finish a practice set and return the next day.",
  },
  {
    image: images.books,
    label: "MORNING • EVENING • NIGHT",
    title: "Find the hours that belong to you.",
    text: "Start before college, study through the afternoon or settle in for a night of revision. Explore the available study timings and choose the one that fits your day.",
  },
];

const navItems = [
  ["home","Home"], ["pricing","Seats & fees"], ["shifts","Study timings"],
  ["features","Facilities"], ["courses","Exam preparation"], ["motivation","Study motivation"],
  ["gallery","Gallery"], ["reviews","Library reviews"], ["about","About"],
  ["faq","FAQs"], ["contact","Contact"]
];
const pagePath = page => page === "home" ? "/" : "/" + page;

const stats = [
  ["3+", "Years serving students"],
  ["225", "Study seats"],
  ["24×7", "Library hours"],
  [String(shifts.length), "Study timings"],
];

const courses = [
  {
    name: "UPSC & State PCS",
    category: "Civil services",
    description:
      "Give newspaper reading, standard books and answer writing their own place in your week. Keep a short revision list so yesterday’s reading turns into something you can recall.",
    session:
      "Read one editorial, note its central issue and write a 150-word answer from memory.",
  },
  {
    name: "SSC & Banking",
    category: "Competitive exams",
    description:
      "Use timed blocks for quantitative aptitude, reasoning and English. A quiet seat makes it easier to notice which questions consume more time than they should.",
    session:
      "Attempt a 20-minute practice set. Mark one slow question and solve it a second way.",
  },
  {
    name: "Railway & Other Recruitment Exams",
    category: "Recruitment preparation",
    description:
      "Build a repeatable routine for general awareness, arithmetic and previous-year questions. Keep an error notebook you can revisit before the next mock.",
    session:
      "Reattempt five questions from your last mock and record the reason for each mistake.",
  },
  {
    name: "NEET & JEE",
    category: "Entrance preparation",
    description:
      "Move between concept reading and problem solving. Use a fresh page for each difficult idea, with the formula or diagram on one side and an example on the other.",
    session:
      "Choose one concept, solve three related questions and explain the hardest one without notes.",
  },
  {
    name: "College & University",
    category: "Semester preparation",
    description:
      "Bring your syllabus, lecture notes and pending assignments together. Use the first part of your session to organise the topic and the second part to practise an exam answer.",
    session:
      "Turn one unit of your syllabus into five questions and write an outline for two of them.",
  },
  {
    name: "Online Courses & Skill Learning",
    category: "Independent learning",
    description:
      "Use the library Wi-Fi for a lecture, then give yourself a separate block to apply what you learned. Bring headphones for videos and keep a small project open beside your notes.",
    session:
      "Complete one lesson and build or write one example before starting the next video.",
  },
];

const facilities = [
  [
    "📚",
    "Dedicated Study Seats",
    "An individual place for your books, handwritten notes and the work you want to finish today.",
  ],
  [
    "💧",
    "Cool Drinking Water",
    "Refill your bottle during a break and settle back into your session.",
  ],
  [
    "🥤",
    "Refreshment Area",
    "Step away from the reading space for a short refreshment break.",
  ],
  [
    "🍱",
    "Lunch Area",
    "Bring your meal and take a comfortable lunch break during longer study days.",
  ],
  [
    "📰",
    "Daily Newspaper",
    "Read editorials, follow current affairs and build your own daily notes.",
  ],
  [
    "📶",
    "High-Speed Wi-Fi",
    "Access online classes, reference material, mock tests and digital notes.",
  ],
  [
    "🤫",
    "Peaceful Reading Environment",
    "Work through a demanding topic in a quiet and disciplined setting.",
  ],
  [
    "🔌",
    "Charging Facility",
    "Keep your laptop or phone ready for lectures, practice papers and revision.",
  ],
  [
    "👥",
    "Student Community",
    "Study alongside people preparing for different exams and academic goals.",
  ],
];

const reasons = [
  [
    "🎯",
    "A routine you can repeat",
    "Choose a shift and give your preparation a regular starting time. Even a difficult day is easier to begin when you know where you will sit.",
  ],
  [
    "🕐",
    "Hours that fit your day",
    "Morning, evening and night shifts give students a choice around college, work and family responsibilities.",
  ],
  [
    "📝",
    "Room for different ways of learning",
    "Read from a textbook, solve a paper by hand or use headphones for an online lecture. Bring the material that works for you.",
  ],
  [
    "💰",
    "Clear monthly options",
    "Compare Normal and Special seats in one place, then speak to the library about availability in your preferred shift.",
  ],
];

const focusIdeas = [
  {
    label: "I’m finding it hard to start",
    title: "Start with one question.",
    text: "Open the chapter you have been putting off. Turn its first heading into a question and read just far enough to answer it. An actual question gives your first ten minutes a purpose.",
    task: "Write the question at the top of a fresh page. Answer it in three lines.",
  },
  {
    label: "I need a routine",
    title: "Decide tomorrow’s first task today.",
    text: "Before packing your bag, leave yourself one precise instruction. “Solve questions 6–10 on page 42” is much easier to begin than “study maths”.",
    task: "Write tomorrow’s first task on a slip of paper and leave it inside your notebook.",
  },
  {
    label: "I keep forgetting",
    title: "Give your memory a turn before your notes.",
    text: "Close the book and write everything you remember about a small topic. Then reopen it and fill the gaps in another colour. Those gaps are your next revision list.",
    task: "Pick yesterday’s topic and recall three points before checking your notes.",
  },
  {
    label: "My mock score was low",
    title: "Read the mistakes before the marks.",
    text: "Choose three wrong answers. For each one, decide whether the problem was a missed concept, a reading mistake or time pressure. Each cause needs a different kind of practice.",
    task: "Redo one question slowly and write the clue you want to notice next time.",
  },
];

const gallery = [
  ["photo-1522202176988-66273c2fd55f", "Study Space", "Shared study time"],
  ["photo-1523240795612-9a054b0db644", "Community", "Learning together"],
  ["photo-1503676260728-1c00da094a0b", "Preparation", "Time for a new chapter"],
  [
    "photo-1529156069898-49953e39b3ac",
    "Environment",
    "A break between sessions",
  ],
  [
    "photo-1516321318423-f06f85e504b3",
    "Digital Learning",
    "Working through a lesson",
  ],
  ["photo-1524995997946-a1c2e315a42f", "Reading", "Among the books"],
];

const faqs = [
  [
    "What are the monthly seat fees?",
    `The Normal Seat is listed at ${plans[0].price} per month and the Special Seat at ${plans[1].price} per month. Call the library to confirm current fees and availability.`,
  ],
  [
    "Can I study here for my own course or exam?",
    "Yes. Bring the books, notes or online material for your own preparation. The study ideas on this page cover competitive exams, college subjects and independent learning.",
  ],
  [
    "Which shift should I choose?",
    "Morning runs from 8 AM to 2 PM, evening from 2 PM to 8 PM, and night from 8 PM to 8 AM. Choose the hours you can attend consistently and ask about seats in that shift.",
  ],
  [
    "How do I join as a new student?",
    "Compare the seat plans and create a student account. If you already have an account, use Student Login to continue.",
  ],
  [
    "Can I bring my laptop and lunch?",
    "Wi-Fi, charging, a refreshment area and a separate lunch area are available. Please use headphones for lectures so other students can concentrate.",
  ],
];

function usePlanPath() {
  const { student, adminSession } = useAuth();
  if (student && sessionStorage.getItem("drishtiDashboardRole") === "student") return "/dashboard";
  if (adminSession.profile) return "/admin/dashboard";
  return student ? "/dashboard" : "/login";
}

function Logo({ onClick }) {
  return (
    <Link
      to="/"
      className="nd-logo"
      onClick={onClick}
      aria-label="New Drishti Library home"
    >
      <span className="nd-logo-icon">
        <img src="/LibraryLogo.png" alt="" width="42" height="42" />
      </span>
      <span className="nd-logo-text">
        <strong>New Drishti</strong>
        <small>LIBRARY</small>
      </span>
    </Link>
  );
}

function SectionHeading({ label, children, text }) {
  return (
    <div className="nd-section-heading">
      <span className="nd-section-label">{label}</span>
      <h2>{children}</h2>
      {text && <p>{text}</p>}
    </div>
  );
}

function StudentAccountLink({ children, ...props }) {
  const to = usePlanPath();
  return <Link {...props} to={to}>{to === "/admin/dashboard" ? "Admin Dashboard" : to === "/dashboard" ? "My Dashboard" : children}</Link>;
}

function BookOpening({ requested }) {
  const [visible, setVisible] = useState(() =>
    requested || !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    if (!visible) return;
    const finish = () => setVisible(false);
    const timer = window.setTimeout(finish, 2600);
    window.addEventListener("pointerdown", finish, { once: true });
    window.addEventListener("keydown", finish, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", finish);
      window.removeEventListener("keydown", finish);
    };
  }, [visible]);
  return visible ? createPortal(
    <div className="ndl-opening" style={requested ? {display:"grid"} : undefined} aria-hidden="true">
      <div className="ndl-volume">
        <div className="ndl-paper-stack" />
        {[0,1,2].map(n => <i key={n} className="ndl-turning-page" style={{ "--leaf": n }} />)}
        <div className="ndl-front-cover"><span>New Drishti<br/>Library</span></div>
      </div>
    </div>, document.body
  ) : null;
}

export default function Home({ page = "home" }) {
  const [introRun, setIntroRun] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [focusIndex, setFocusIndex] = useState(0);
  const planPath = usePlanPath();
  const { hash } = useLocation();
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  const mainRef = useRef(null);
  useEffect(() => {
    const main = mainRef.current;
    if (!main || page !== "home" || !window.IntersectionObserver) return;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const targets = main.querySelectorAll(":scope > section:not(.nd-hero), :scope > #community-boards, .nd-stats-grid > *, .community-board, .nd-seat-overview");
    const observer = new IntersectionObserver(entries => {
      for (const {target,isIntersecting,boundingClientRect} of entries) {
        if (!isIntersecting) {
          target.classList.remove("landing-reveal");
          target.style.setProperty("--entry-offset", boundingClientRect.bottom <= 0 ? "-18px" : "18px");
        } else if (motion.matches) target.classList.add("landing-reveal");
      }
    }, {threshold:0});
    targets.forEach(el => observer.observe(el));
    return () => {
      observer.disconnect();
      targets.forEach(el => { el.classList.remove("landing-reveal"); el.style.removeProperty("--entry-offset"); });
    };
  }, [page]);

  function tiltBooks(event) {
    if (paused || event.pointerType !== "mouse" || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const hero = event.currentTarget;
    const rect = hero.getBoundingClientRect();
    hero.style.setProperty("--book-yaw", (12 * ((event.clientX - rect.left) / rect.width - .5)) + "deg");
    hero.style.setProperty("--book-pitch", (8 * (.5 - (event.clientY - rect.top) / rect.height)) + "deg");
  }

  const slide = slides[slideIndex];
  const focus = focusIdeas[focusIndex];

  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  useEffect(() => {
    if (page !== "home" || paused || menuOpen) return;
    const timer = window.setInterval(() => {
      setSlideIndex((index) => (index + 1) % slides.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [page, paused, menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    function onEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        document.getElementById("nd-menu-toggle")?.focus();
      }
    }
    const outside = e => { if (!e.target.closest(".nd-navbar")) setMenuOpen(false); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
  }

  function showSlide(index) {
    setSlideIndex((index + slides.length) % slides.length);
    setPaused(true);
  }

  const legacy = hash.slice(1) === "services" ? "features" : hash.slice(1);
  if (page === "home" && legacy && navItems.some(([id])=>id === legacy)) return <Navigate replace to={pagePath(legacy)} />;
  return (
    <div className="nd-library-page drishti-home drishti-expanded" data-landing={page === "home" || undefined}>
      {page === "home" && <BookOpening key={introRun} requested={introRun > 0} />}
      <header className={`nd-navbar ${menuOpen ? "nd-navbar-open" : ""}`}>
        <div className="nd-navbar-inner">
          <Logo onClick={() => {closeMenu(); window.scrollTo(0,0);}} />

          <nav
            id="nd-home-nav"
            className={`nd-nav ${menuOpen ? "nd-nav-open" : ""}`}
            aria-label="Main navigation"
          >
            {navItems.map(([id, label]) => (
              <Link
                key={id}
                to={pagePath(id)} aria-current={page === id ? "page" : undefined}
                className={page === id ? "active" : ""}
                onClick={closeMenu}
              >
                {label}
              </Link>
            ))}
            <StudentAccountLink className="nd-mobile-login" onClick={closeMenu}>Login</StudentAccountLink>
            <Link to="/pricing" className="nd-mobile-book" onClick={closeMenu}>
              Book Seat →
            </Link>
          </nav>

          <div className={"nd-navbar-actions" + (planPath !== "/login" ? " nd-session-actions" : "")}>
            <StudentAccountLink className="nd-login-btn">Login</StudentAccountLink>
            <Link to="/pricing" className="nd-book-btn">
              Book Seat →
            </Link>
          </div>

          <button
            id="nd-menu-toggle"
            type="button"
            className={`nd-menu-btn ${menuOpen ? "active" : ""}`}
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="nd-home-nav"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>
      <LanguageSwitch />

      <main ref={mainRef}>
        {page === "home" && <PublicBoard />}
        {/* PHOTO CAROUSEL */}
        {page === "home" && (<section
          onPointerMove={tiltBooks}
          onPointerLeave={e => {
            e.currentTarget.style.removeProperty("--book-pitch");
            e.currentTarget.style.removeProperty("--book-yaw");
          }}
          id="home"
          className="nd-hero"
          aria-label="Welcome to New Drishti Library"
        >
          {slides.map((item, index) => (
            <div
              key={item.title}
              className={`nd-slide ${index === slideIndex ? "nd-slide-active" : ""}`}
              style={{ backgroundImage: `url("${item.image}")` }}
              aria-hidden="true"
            >
              <div className="nd-hero-overlay" />
            </div>
          ))}

          <div className="nd-hero-content">
            <div className="landing-hero-label">
              <div className="nd-hero-badge">{slide.label}</div>
              <div className="landing-book-scene" data-paused={paused || menuOpen} aria-hidden="true">
                <div className="landing-books"><i /><i /><i /></div>
              </div>
            </div>
            <h1 key={slide.title}>{slide.title}</h1>
            <p>{slide.text}</p>
            <div className="nd-hero-buttons">
              <Link to="/pricing" className="nd-primary-btn">
                Book Seat →
              </Link>
              {planPath !== "/admin/dashboard" && <StudentAccountLink className="nd-secondary-btn">Login</StudentAccountLink>}
              {page === "home" && <button type="button" className="nd-secondary-btn" onClick={() => setIntroRun(n => n + 1)}>Replay book intro</button>}
            </div>
            <div className="nd-hero-trust">
              <span>✓ 225 study seats</span>
              <span>✓ Open 24×7</span>
              <span>✓ 3+ years serving students</span>
            </div>
          </div>

          <div className="dx-carousel" aria-label="Slideshow controls">
            <button
              type="button"
              onClick={() => showSlide(slideIndex - 1)}
              aria-label="Previous slide"
            >
              ←
            </button>
            {slides.map((item, index) => (
              <button
                key={item.title}
                type="button"
                className="dx-dot"
                aria-label={`Show slide ${index + 1}`}
                aria-pressed={index === slideIndex}
                onClick={() => showSlide(index)}
              >
                <span />
              </button>
            ))}
            <button
              type="button"
              onClick={() => showSlide(slideIndex + 1)}
              aria-label="Next slide"
            >
              →
            </button>
            <button type="button" onClick={() => setPaused((value) => !value)}>
              {paused ? "Play" : "Pause"}
            </button>
          </div>
        </section>)}

        {["home", "pricing", "shifts"].includes(page) && <SeatOverview />}

        {/* INTRO */}
        {page === "courses" && (<section className="nd-intro">
          <div className="nd-section-container nd-intro-grid">
            <div>
              <span className="nd-section-label">YOUR STUDY SPACE</span>
              <h2>
                Where <span>focus</span> meets opportunity.
              </h2>
            </div>
            <div className="nd-intro-text">
              <p>
                A good study day often begins with a simple decision: where will
                I sit, and what will I finish? At New Drishti Library, you can
                bring a chapter, a mock paper or an unfinished assignment and
                give it a proper place in your day.
              </p>
              <p>
                Explore the seats, find your preferred shift and see how
                students preparing for different courses can use the space.
              </p>
              <Link to="/courses" className="nd-text-link">
                Explore study options →
              </Link>
            </div>
          </div>
        </section>)}

        {/* STATS */}
        {page === "home" && (<section className="nd-stats" aria-label="Library at a glance">
          <div className="nd-section-container nd-stats-grid">
            {stats.map(([value, label]) => (
              <div className="nd-stat" key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>)}

        {/* COURSES & EXAM PREPARATION */}
        {page === "courses" && (<section id="courses" className="dx-courses">
          <div className="nd-section-container">
            <SectionHeading
              label="COURSES & EXAM PREPARATION"
              text="Find your preparation area and open a card for one practical way to use your next session."
            >
              What are you <span>studying for?</span>
            </SectionHeading>

            <div className="dx-course-grid">
              {courses.map((course) => (
                <article className="dx-course-card" key={course.name}>
                  <span className="dx-course-category">{course.category}</span>
                  <h3>{course.name}</h3>
                  <p>{course.description}</p>
                  <details>
                    <summary>Try a study session</summary>
                    <p>{course.session}</p>
                  </details>
                </article>
              ))}
            </div>
          </div>
        </section>)}

        {/* ABOUT US */}
        {page === "about" && (<section id="about" className="nd-about">
          <div className="nd-section-container nd-about-grid">
            <div className="nd-about-image">
              <img
                src={images.about}
                alt="A library reading room lined with bookshelves"
                loading="lazy"
              />
              <div className="nd-about-floating-card">
                <strong>3+ years</strong>
                <span>of supporting student routines</span>
              </div>
            </div>
            <div className="nd-about-content">
              <span className="nd-section-label">
                ABOUT NEW DRISHTI LIBRARY
              </span>
              <h2>
                More than three years of making <span>room for study.</span>
              </h2>
              <p>
                For more than three years, New Drishti Library has offered a
                peaceful and disciplined environment for students. The idea is
                simple: when you arrive to study, the essentials should already
                be there. A seat, water, a charging point and a quiet room let
                you open your books and begin.
              </p>
              <p>
                Every student brings a different timetable. Some arrive early
                for a demanding subject. Others come after college with a list
                of assignments or choose the night shift for uninterrupted
                revision. Our study timings make space for these different
                routines.
              </p>
              <p>
                We also know that a long session needs a proper break. A
                separate lunch area, a refreshment space and a daily newspaper
                help make the library a place you can settle into for the day.
              </p>
              <div className="nd-about-points">
                {[
                  "Quiet and disciplined reading space",
                  "Morning, evening and night shifts",
                  "Facilities for books and digital learning",
                  "Monthly Normal and Special seat options",
                ].map((point) => (
                  <div key={point}>
                    <span>✓</span>
                    <p>{point}</p>
                  </div>
                ))}
              </div>
              <Link to="/contact" className="nd-text-link">
                Talk to the library →
              </Link>
            </div>
          </div>
        </section>)}

        {/* FACILITIES */}
        {page === "features" && (<section id="services" className="nd-services">
          <div className="nd-section-container">
            <SectionHeading
              label="OUR FACILITIES"
              text="The essentials for a short revision session or a full day with your books."
            >
              Everything you need to <span>study comfortably.</span>
            </SectionHeading>
            <div className="nd-services-grid">
              {facilities.map(([icon, title, text]) => (
                <article key={title} className="nd-service-card">
                  <div className="nd-service-top">
                    <div className="nd-service-icon" aria-hidden="true">
                      {icon}
                    </div>
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <div className="nd-card-line" />
                </article>
              ))}
            </div>
          </div>
        </section>)}

        {/* WHY CHOOSE US */}
        {page === "features" && (<section className="nd-why-us">
          <div className="nd-section-container">
            <SectionHeading label="WHY CHOOSE US">
              A library that fits <span>the way you study.</span>
            </SectionHeading>
            <div className="nd-why-grid">
              {reasons.map(([icon, title, text]) => (
                <article key={title} className="nd-why-card">
                  <div className="nd-why-icon" aria-hidden="true">
                    {icon}
                  </div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>)}

        {/* STUDY SHIFTS */}
        {page === "shifts" && (<section id="shifts" className="nd-timings">
          <div className="nd-section-container">
            <SectionHeading
              label="STUDY TIMINGS"
              text="Choose the shift you can return to consistently. Call the library for availability in that shift."
            >
              Find your <span>study hours.</span>
            </SectionHeading>
            <div className="nd-timing-grid">
              {shifts.map(([name, time, text]) => (
                <article className="nd-timing-card" key={name}>
                  <span className="nd-timing-label">{name}</span>
                  <h3>{time}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
            <div className="nd-open-badge">
              <span>●</span> New Drishti Library — Open 24×7
            </div>
          </div>
        </section>)}

        {/* BOOK SEAT */}
        {page === "pricing" && (<section id="pricing" className="nd-pricing">
          <div className="nd-section-container">
            <SectionHeading
              label="MONTHLY MEMBERSHIP"
              text="Compare the facilities and monthly fee, then continue through your student account."
            >
              Choose your <span>study seat.</span>
            </SectionHeading>
            <div className="nd-pricing-grid">
              {plans.map((plan) => (
                <article
                  key={plan.name}
                  className={`nd-price-card ${plan.featured ? "nd-price-featured" : ""}`}
                >
                  <h3>{plan.name}</h3>
                  <div className="nd-price-block">
                    <span className="nd-price-amount">{plan.price}</span>
                    <span className="nd-price-period"> / month</span>
                  </div>
                  <p className="nd-price-description">{plan.description}</p>
                  <div className="nd-price-features">
                    {plan.features.map((feature) => (
                      <div key={feature}>
                        <span>✓</span>
                        <p>{feature}</p>
                      </div>
                    ))}
                  </div>
                  <Link to={planPath} className="nd-price-btn">
                    {plan.button} →
                  </Link>
                </article>
              ))}
            </div>
            <p className="nd-pricing-note">
              First visit?{" "}
              <Link to="/register">Create your student account</Link>. For
              current fees and availability, call{" "}
              <a href="tel:+916394468584">6394468584</a>.
            </p>
          </div>
        </section>)}

        {/* INTERACTIVE STUDY MOTIVATION */}
        {page === "motivation" && (<section id="motivation" className="dh-focus-section">
          <div className="nd-section-container dh-focus-grid">
            <div className="dh-focus-intro">
              <span className="nd-section-label">STUDY MOTIVATION</span>
              <h2>
                How is your <em>preparation going?</em>
              </h2>
              <p>
                Pick what feels closest to today. Take one practical task back
                to your desk.
              </p>
              <div
                className="dh-focus-options"
                role="group"
                aria-label="Choose your study challenge"
              >
                {focusIdeas.map((item, index) => (
                  <button
                    key={item.label}
                    type="button"
                    aria-pressed={focusIndex === index}
                    onClick={() => setFocusIndex(index)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <article
              className="dh-focus-note"
              aria-live="polite"
              aria-atomic="true"
            >
              <span className="dh-note-label">{focus.label}</span>
              <h3>{focus.title}</h3>
              <p>{focus.text}</p>
              <div className="dh-today-task">
                <strong>Try this today</strong>
                <p>{focus.task}</p>
              </div>
            </article>
          </div>
        </section>)}

        {/* GALLERY */}
        {page === "gallery" && (<section id="gallery" className="nd-gallery">
          <div className="nd-section-container">
            <SectionHeading label="GALLERY">
              Scenes from <span>study life.</span>
            </SectionHeading>
            <div className="nd-gallery-grid">
              {gallery.map(([image, category, title]) => (
                <div key={image} className="nd-gallery-card">
                  <div className="nd-gallery-image-wrap">
                    <img
                      src={`https://images.unsplash.com/${image}?auto=format&fit=crop&w=850&q=80`}
                      alt={title}
                      loading="lazy"
                    />
                    <div className="nd-gallery-overlay">
                      <span>{category}</span>
                      <h3>{title}</h3>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>)}

        {/* MOTIVATION QUOTE */}
        {page === "motivation" && (<section className="nd-quote">
          <div className="nd-quote-overlay" />
          <div className="nd-section-container nd-quote-content">
            <span>A THOUGHT FOR YOUR NEXT SESSION</span>
            <h2>
              “On a difficult day, <em>finish one page.</em>”
            </h2>
            <p>
              Write the date beside it. At the end of the week, look back at
              those pages. They are a better record of your effort than any
              single afternoon felt at the time.
            </p>
            <Link to="/motivation" className="nd-primary-btn">
              Find today’s study task →
            </Link>
          </div>
        </section>)}

        {/* FAQ */}
        {page === "faq" && (<section id="faq" className="dh-faq">
          <div className="nd-section-container dh-faq-layout">
            <div>
              <span className="nd-section-label">BEFORE YOU JOIN</span>
              <h2>Questions students ask.</h2>
              <p>Seats, timings, courses and your first day at the library.</p>
            </div>
            <div className="dh-faq-list">
              {faqs.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>)}

        {/* CONTACT */}
        {page === "contact" && (<section id="contact" className="nd-contact">
          <div className="nd-section-container nd-contact-grid">
            <div className="nd-contact-content">
              <span className="nd-section-label">CONTACT NEW DRISHTI</span>
              <h2>Have a seat or shift in mind?</h2>
              <p>
                Call to check your preferred shift, ask about a Normal or
                Special seat, or find out what to bring for your first visit.
              </p>
              <a href="tel:+916394468584" className="nd-phone">
                <span aria-hidden="true">📞</span>
                <div>
                  <small>Call the library</small>
                  <strong>6394468584</strong>
                </div>
              </a>
              <div className="nd-contact-extra">
                <div className="nd-contact-extra-item">
                  <span aria-hidden="true">📍</span>
                  <div>
                    <small>Visit us</small>
                    <strong>New Drishti Library</strong>
                  </div>
                </div>
                <div className="nd-contact-extra-item">
                  <span aria-hidden="true">🕐</span>
                  <div>
                    <small>Library hours</small>
                    <strong>Open 24×7</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="nd-contact-card">
              <div className="nd-contact-card-icon" aria-hidden="true">
                📚
              </div>
              <h3>Ready for your first study session?</h3>
              <p>
                Create your student account to get started. Already registered?
                Use Student Login to continue.
              </p>
              <Link to="/register" className="nd-primary-btn">
                Create an account →
              </Link>
              {planPath !== "/admin/dashboard" && <StudentAccountLink className="dx-contact-login">
                Student Login
              </StudentAccountLink>}
            </div>
          </div>
        </section>)}
        {page === "home" && <><div id="community-boards"><Community preview /></div><Reviews preview /></>}
      {["lost","doubts","papers"].includes(page) && <section className="board-directory">
          <Link to="/#community-boards">← Community boards</Link>
          <Community only={page} />
        </section>}
      </main>

      {/* FOOTER */}
      <footer className="nd-footer dh-footer">
        <div className="nd-section-container nd-footer-grid">
          <div className="nd-footer-brand">
            <Logo />
            <p>
              More than three years of providing a peaceful study environment.
              Dedicated seats, flexible shifts and a familiar desk for your next
              chapter.
            </p>
            <a href="tel:+916394468584" className="dh-footer-phone">
              Call 6394468584 ↗
            </a>
          </div>
          <div className="nd-footer-column">
            <h4>Exam resources</h4>
            <a href="https://ssc.gov.in/">Staff Selection Commission ↗</a>
            <a href="https://nta.ac.in/Quiz">NTA mock tests ↗</a>
          </div>
          <div className="nd-footer-column">
            <h4>Study together</h4>
            <Link to="/community/papers">Previous year papers</Link>
            <Link to="/community/doubts">Ask a study question</Link>
            <Link to="/community/lost">Lost &amp; Found</Link>
          </div>
        </div>
        <div className="nd-footer-bottom">
          <p>© {new Date().getFullYear()} New Drishti Library.</p>
          <div className="dh-footer-utility">
            <Link to="/admin/login">Admin Login</Link>
            <Link to="/">Back to top ↑</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
