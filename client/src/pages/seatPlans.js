export const shifts = [
  [
    "Morning Shift",
    "8 AM – 2 PM",
    "Use the earlier hours for new concepts, detailed reading or the subject that needs your freshest attention.",
  ],
  [
    "Evening Shift",
    "2 PM – 8 PM",
    "Settle into a steady afternoon routine for practice papers, online classes or revision after college.",
  ],
  [
    "Night Shift",
    "8 PM – 8 AM",
    "A twelve-hour study window for students who prefer working in the evening and overnight.",
  ],
  ["Full day", "8 AM – 8 PM", "Study across the morning and afternoon."],
  ["Round the clock", "24 Hours", "Full-day and overnight access."],
];

const sharedFeatures = [
  "Wi-Fi and charging facility",
  "Cool drinking water",
  "Refreshment and lunch areas",
  "Daily newspaper",
];

export const plans = [
  {
    name: "Normal Seat",
    price: "₹700",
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
