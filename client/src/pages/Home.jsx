import { PublicBoard } from "./updates/Updates";
import { useAuth } from "../context/useAuth";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../index.css";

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
    text: "A quiet desk, an open notebook and a little time of your own. Find your study seat at New Drishti Library, with monthly plans starting at ₹800.",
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
    text: "Start before college, study through the afternoon or settle in for a night of revision. Explore three study shifts and choose the one that fits your day.",
  },
];

const navItems = [
  ["home", "Home"],
  ["courses", "Courses"],
  ["services", "Facilities"],
  ["pricing", "Seats & Fees"],
  ["about", "About"],
  ["contact", "Contact"],
];

const stats = [
  ["3+", "Years serving students"],
  ["225", "Study seats"],
  ["24×7", "Library hours"],
  ["3", "Daily study shifts"],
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

const shifts = [
  [
    "Morning Shift",
    "08:00 AM – 02:00 PM",
    "Use the earlier hours for new concepts, detailed reading or the subject that needs your freshest attention.",
  ],
  [
    "Evening Shift",
    "02:00 PM – 08:00 PM",
    "Settle into a steady afternoon routine for practice papers, online classes or revision after college.",
  ],
  [
    "Night Shift",
    "08:00 PM – 08:00 AM",
    "A twelve-hour study window for students who prefer working in the evening and overnight.",
  ],
];

const sharedFeatures = [
  "Wi-Fi and charging facility",
  "Cool drinking water",
  "Refreshment and lunch areas",
  "Daily newspaper",
];

const plans = [
  {
    name: "Normal Seat",
    price: "₹600",
    description: "An individual seat for everyday study and exam preparation.",
    features: ["Dedicated study seat", ...sharedFeatures],
    button: "Book Normal Seat",
  },
  {
    name: "Special Seat",
    price: "₹1,200",
    description: "A premium dedicated seat with priority seat selection.",
    features: [
      "Premium dedicated seat",
      "Priority seat selection",
      ...sharedFeatures,
    ],
    button: "Book Special Seat",
    featured: true,
  },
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
    "The Normal Seat is listed at ₹800 per month and the Special Seat at ₹1,200 per month. Call the library to confirm current fees and availability.",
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

function getPlanPath() {
  if (localStorage.getItem("library_admin_token")) return "/admin/dashboard";
  if (localStorage.getItem("library_token")) return "/dashboard";
  return "/login";
}

function AdminAccountLink() {
  const active=Boolean(localStorage.getItem("library_admin_token"));
  return <Link to={active?"/admin/dashboard":"/admin/login"}>{active?"Admin Dashboard":"Admin Login"}</Link>;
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
  const { isAuthenticated, student } = useAuth();
  const adminSignedIn = Boolean(localStorage.getItem("library_admin_token"));
  const signedIn = isAuthenticated && student?.role === "student";

  return (
    <Link {...props} to={adminSignedIn ? "/admin/dashboard" : signedIn ? "/dashboard" : "/login"}>
      {adminSignedIn ? "Admin Dashboard" : signedIn ? "My Dashboard" : children}
    </Link>
  );
}

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [focusIndex, setFocusIndex] = useState(0);
  const [activeSection, setActiveSection] = useState("home");
  const [planPath, setPlanPath] = useState(getPlanPath);
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  const slide = slides[slideIndex];
  const focus = focusIdeas[focusIndex];

  useEffect(() => {
    const sync = () => setPlanPath(getPlanPath());
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("auth-changed", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("auth-changed", sync);
    };
  }, []);

  useEffect(() => {
    if (paused || menuOpen) return;
    const timer = window.setInterval(() => {
      setSlideIndex((index) => (index + 1) % slides.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [paused, menuOpen]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        }
      },
      { rootMargin: "-15% 0px -65% 0px" },
    );
    navItems.forEach(([id]) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function onEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        document.getElementById("nd-menu-toggle")?.focus();
      }
    }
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

  return (
    <div className="nd-library-page drishti-home drishti-expanded">
      <header className={`nd-navbar ${menuOpen ? "nd-navbar-open" : ""}`}>
        <div className="nd-navbar-inner">
          <Logo onClick={closeMenu} />

          <nav
            id="nd-home-nav"
            className={`nd-nav ${menuOpen ? "nd-nav-open" : ""}`}
            aria-label="Main navigation"
          >
            {navItems.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                className={activeSection === id ? "active" : ""}
                onClick={closeMenu}
              >
                {label}
              </a>
            ))}
            <StudentAccountLink className="nd-mobile-login" onClick={closeMenu}>
              Login
            </StudentAccountLink>
            <a href="#pricing" className="nd-mobile-book" onClick={closeMenu}>
              Book Seat →
            </a>
          </nav>

          <div className="nd-navbar-actions">
            <StudentAccountLink className="nd-login-btn">
              Login
            </StudentAccountLink>
            <a href="#pricing" className="nd-book-btn">
              Book Seat →
            </a>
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

      <main>
        <PublicBoard />
        {/* PHOTO CAROUSEL */}
        <section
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
            <div className="nd-hero-badge">{slide.label}</div>
            <h1>{slide.title}</h1>
            <p>{slide.text}</p>
            <div className="nd-hero-buttons">
              <a href="#pricing" className="nd-primary-btn">
                Book Seat →
              </a>
              <StudentAccountLink className="nd-secondary-btn">
                Login
              </StudentAccountLink>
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
        </section>

        {/* INTRO */}
        <section className="nd-intro">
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
              <a href="#courses" className="nd-text-link">
                Explore study options →
              </a>
            </div>
          </div>
        </section>

        {/* STATS */}
        <section className="nd-stats" aria-label="Library at a glance">
          <div className="nd-section-container nd-stats-grid">
            {stats.map(([value, label]) => (
              <div className="nd-stat" key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* COURSES & EXAM PREPARATION */}
        <section id="courses" className="dx-courses">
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
        </section>

        {/* ABOUT US */}
        <section id="about" className="nd-about">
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
                revision. Our three daily shifts make space for these different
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
              <a href="#contact" className="nd-text-link">
                Talk to the library →
              </a>
            </div>
          </div>
        </section>

        {/* FACILITIES */}
        <section id="services" className="nd-services">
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
        </section>

        {/* WHY CHOOSE US */}
        <section className="nd-why-us">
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
        </section>

        {/* STUDY SHIFTS */}
        <section id="shifts" className="nd-timings">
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
        </section>

        {/* BOOK SEAT */}
        <section id="pricing" className="nd-pricing">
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
        </section>

        {/* INTERACTIVE STUDY MOTIVATION */}
        <section id="motivation" className="dh-focus-section">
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
        </section>

        {/* GALLERY */}
        <section id="gallery" className="nd-gallery">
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
        </section>

        {/* MOTIVATION QUOTE */}
        <section className="nd-quote">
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
            <a href="#motivation" className="nd-primary-btn">
              Find today’s study task →
            </a>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="dh-faq">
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
        </section>

        {/* CONTACT */}
        <section id="contact" className="nd-contact">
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
              <StudentAccountLink className="dx-contact-login">
                Student Login
              </StudentAccountLink>
            </div>
          </div>
        </section>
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
            <h4>Explore the library</h4>
            <a href="#about">Our story</a>
            <a href="#courses">Courses & exam preparation</a>
            <a href="#services">Facilities</a>
            <a href="#gallery">Gallery</a>
            <a href="#motivation">Study motivation</a>
          </div>
          <div className="nd-footer-column">
            <h4>Student desk</h4>
            <a href="#pricing">Book Seat &amp; view fees</a>
            <Link to="/register">Create an account</Link>
            <StudentAccountLink>Student Login</StudentAccountLink>
            <AdminAccountLink />
            <a href="#faq">Common questions</a>
            <a href="#contact">Contact the library</a>
          </div>
          <div className="nd-footer-column">
            <h4>Plan your visit</h4>
            <a href="#shifts">View all study timings</a>
            <span>Morning · 8 AM – 2 PM</span>
            <span>Evening · 2 PM – 8 PM</span>
            <span>Night · 8 PM – 8 AM</span>
            <span>Open 24 hours</span>
          </div>
        </div>
        <div className="nd-footer-bottom">
          <p>© {new Date().getFullYear()} New Drishti Library.</p>
          <div className="dh-footer-utility">
            <AdminAccountLink />
            <a href="#home">Back to top ↑</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
