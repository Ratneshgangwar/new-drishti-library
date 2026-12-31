import "./library-rules.css";

const rules = [
  [
    "Keep the study hall silent",
    "Please read silently. Talking, whispering and reading aloud are prohibited in the study hall."
  ],
  [
    "Silence your phone",
    "Set your phone to silent or vibrate when you enter. Step outside the hall to take calls."
  ],
  [
    "Use your assigned seat",
    "Sit in the seat assigned through the portal or by the admin. Ask for permission before changing seats."
  ],
  [
    "Meals and cleanliness",
    "Use the designated lunch area for meals and snacks. Keep food off study desks and put waste in the bin."
  ],
  [
    "Follow your shift timings",
    "Attend during your chosen shift and vacate your seat on time so the next student can settle in."
  ],
  [
    "Look after your belongings",
    "You are responsible for your laptop, phone, books and bag. Take valuables with you when you leave your seat."
  ],
  [
    "Pay your monthly fee on time",
    "Pay by your monthly due date. If payment is late, your reserved seat will be listed as available on the portal and allotted to a new student."
  ],
  [
    "Protect library property",
    "Keep desks, chairs and walls free of writing. Handle all library property with care and do not damage it."
  ]
];

export default function LibraryRules() {
  return <section className="nd-rules" aria-labelledby="library-rules-title">
    <div className="nd-section-container">
      <h2 id="library-rules-title">Library rules</h2>
      <p>All students at New Drishti Library, Bisalpur must follow these rules to keep the hall quiet and ready for study.</p>
      <ol role="list">
        {rules.map(([heading, message], index) => (
          <li key={heading}>
            <span className="nd-rule-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <h3>{heading}</h3>
            <p>{message}</p>
          </li>
        ))}
      </ol>
    </div>
  </section>;
}
