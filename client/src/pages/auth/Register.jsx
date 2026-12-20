import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";

const monthlyFees = {
  "8 AM – 2 PM": 400,
  "2 PM – 8 PM": 400,
  "8 AM – 8 PM": 700,
  "8 PM – 8 AM": 700,
  "24 Hours": 1200
};

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [form, setForm] = useState({
    fullName: "",
    mobile: "",
    email: "",
    password: "",
    confirmPassword: "",
    joiningDate: "", parentMobile: "",
    fatherName: "",
    motherName: "",
    address: "",
    course: "",
    preferredShift: "",
  });

  const [photo, setPhoto] = useState(null);
  const [aadhaar, setAadhaar] = useState(null);

  const [photoPreview, setPhotoPreview] = useState("");
  const [aadhaarPreview, setAadhaarPreview] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [errors, setErrors] = useState({});
  const fieldError = (name, message) => setErrors(old => ({ ...old, [name]: message }));
  const hint = name => errors[name] && <p className="register-field-error" id={"error-"+name} role="alert">{errors[name]}</p>;
  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview); }, [photoPreview]);
  useEffect(() => () => { if (aadhaarPreview) URL.revokeObjectURL(aadhaarPreview); }, [aadhaarPreview]);
  const handleChange = (event) => {
    const { name, value } = event.target;

    fieldError(name, "");
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
  };

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!["image/jpeg", "image/jpg", "image/png"].includes(file.type)) {
      fieldError("photo", "Please upload a valid student photo.");
      setPhoto(null);
      setPhotoPreview("");
      event.target.value = "";
      return;
    }

    if (file.size === 0 || file.size > 2 * 1024 * 1024) {
      fieldError("photo", "Student photo must be less than 2 MB.");
      setPhoto(null);
      setPhotoPreview("");
      event.target.value = "";
      return;
    }

    fieldError("photo", "");
    setPhoto(file);

    const previewUrl = URL.createObjectURL(file);
    setPhotoPreview(previewUrl);
  };

  const handleAadhaarChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "application/pdf",
    ];

    if (!allowedTypes.includes(file.type)) {
      fieldError("aadhaar", "Aadhaar card must be JPG, PNG or PDF.");
      setAadhaar(null);
      setAadhaarPreview("");
      event.target.value = "";
      return;
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      fieldError("aadhaar", "Aadhaar document must be less than 5 MB.");
      setAadhaar(null);
      setAadhaarPreview("");
      event.target.value = "";
      return;
    }

    fieldError("aadhaar", "");
    setAadhaar(file);

    if (file.type.startsWith("image/")) {
      const previewUrl = URL.createObjectURL(file);
      setAadhaarPreview(previewUrl);
    } else {
      setAadhaarPreview("");
    }
  };

  const phoneDigits = value => value.trim().replace(/[ ()-]/g, "").replace(/^(?:\+91|91)(?=\d{10}$)/, "");
  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");

    const mobile = phoneDigits(form.mobile);
    const parentMobile = phoneDigits(form.parentMobile);
    const problems = {};
    for (const [name, label] of Object.entries({ fullName:"full name", mobile:"mobile number", email:"email address", password:"password", confirmPassword:"password confirmation", motherName:"mother’s name", course:"course", fatherName:"father’s name", preferredShift:"study timing", address:"address" })) {
      if (!form[name].trim()) problems[name] = "Please enter your " + label + ".";
    }
    if (!/^\d{10}$/.test(parentMobile)) problems.parentMobile = "Enter a 10-digit parent or guardian contact number.";
    if (mobile && mobile === parentMobile) problems.parentMobile = "Use a different phone number for your parent or guardian.";
    if (!form.joiningDate || !event.currentTarget.elements.joiningDate.validity.valid) problems.joiningDate = "Choose a joining date up to today.";
    if (form.mobile && !/^[0-9]{10}$/.test(mobile)) problems.mobile = "Enter a 10-digit mobile number.";
    if (form.email && event.currentTarget.elements.email.validity.typeMismatch) problems.email = "Enter a valid email address.";
    if (form.password && form.password.length < 6) problems.password = "Use at least 6 characters.";
    if (form.confirmPassword && form.password !== form.confirmPassword) problems.confirmPassword = "Both passwords must match.";
    if (!photo) problems.photo = errors.photo || "Please upload your passport-size photo.";
    if (!aadhaar) problems.aadhaar = errors.aadhaar || "Please upload your Aadhaar card.";
    setErrors(problems);
    const first = Object.keys(problems)[0];
    if (first) {
      const target = event.currentTarget.elements.namedItem(first) || document.getElementById("upload-"+first);
      target?.focus();
      target?.scrollIntoView({block:"center"});
      return;
    }
    try {
      setLoading(true);
      const formData = new FormData();

      formData.append("fullName", form.fullName.trim());
      formData.append("mobile", mobile);
      formData.append("email", form.email.trim());
      formData.append("password", form.password);

      formData.append("joiningDate", form.joiningDate);
      formData.append("parentMobile", parentMobile);
      formData.append("fatherName", form.fatherName.trim());

      formData.append("motherName", form.motherName.trim());

      formData.append("address", form.address.trim());
      formData.append("preferredShift", form.preferredShift);
      formData.append("course", form.course.trim());

      formData.append("photo", photo);
      formData.append("aadhaarDocument", aadhaar);
      await register(formData);

      navigate("/dashboard/fees");
    } catch (error) {
      setError(
        error.response?.data?.message ||
          error.message ||
          "Registration failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page register-page">
      <div className="register-container">
        {/* ================= LEFT SIDE ================= */}

        <div className="register-visual">
          <div className="register-visual-overlay"></div>

          <div className="register-visual-content">
            <div className="register-brand">
              <Link to="/" aria-label="Library home" className="register-brand-icon">
                <img
                  src="/LibraryLogo.png"
                  alt="New Drishti Library logo"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    borderRadius: "inherit",
                    display: "block",
                  }}
                />
              </Link>

              <div>
                <strong>New Drishti</strong>
                <span>LIBRARY</span>
              </div>
            </div>

            <div className="register-hero-content">
              <span className="register-badge">✦ START YOUR JOURNEY</span>

              <h1>
                Build Your
                <br />
                <span>Future Here.</span>
              </h1>

              <p>
                Create your library account and get access to a peaceful,
                focused and productive environment designed for your dreams.
              </p>

              <div className="register-motivation">
                <div className="motivation-item">
                  <span>📚</span>

                  <div>
                    <strong>Study With Focus</strong>

                    <small>
                      A peaceful environment for serious preparation.
                    </small>
                  </div>
                </div>

                <div className="motivation-item">
                  <span>🎯</span>

                  <div>
                    <strong>Stay Consistent</strong>

                    <small>Small daily efforts create big results.</small>
                  </div>
                </div>

                <div className="motivation-item">
                  <span>🚀</span>

                  <div>
                    <strong>Achieve Your Goals</strong>

                    <small>Your preparation today builds your tomorrow.</small>
                  </div>
                </div>
              </div>
            </div>

            <div className="register-quote">
              <span>“</span>

              <p>
                Don't study only for an exam.
                <br />
                Study for the life you want to create.
              </p>
            </div>
          </div>
        </div>

        {/* ================= RIGHT SIDE ================= */}

        <div className="register-form-side">
          <div className="register-card">
            <div className="register-mobile-brand">
              <Link to="/" aria-label="Library home" className="brand-icon">
                <img
                  src="/LibraryLogo.png"
                  alt="New Drishti Library logo"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                    borderRadius: "inherit",
                    display: "block",
                  }}
                />
              </Link>

              <div>
                <h1>New Drishti Library</h1>
                <p>Smart Library Management System</p>
              </div>
            </div>

            <div className="register-header">
              <span className="register-small-label">CREATE YOUR ACCOUNT</span>

              <h2>Student Registration</h2>

              <p>Enter your details and upload your documents</p>
            </div>

            {error && (
              <div className="error-message register-error">
                <span>⚠️</span>
                <p>{error}</p>
              </div>
            )}

            <form noValidate onSubmit={handleSubmit}>
              {/* ================= PERSONAL DETAILS ================= */}

              <div className="registration-section-title">
                <span>01</span>

                <div>
                  <strong>Personal Information</strong>
                  <small>Tell us about yourself</small>
                </div>
              </div>

              <div className="form-grid">
                {/* FULL NAME */}

                <div className="form-group">
                  <label htmlFor="fullName">
                    Full Name <span>*</span>
                  </label>

                  {hint("fullName")}
                  <input
                    type="text"
                    id="fullName" required name="fullName" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "error-fullName" : undefined}
                    placeholder="Enter full name"
                    value={form.fullName}
                    onChange={handleChange}
                    autoComplete="name"
                  />
                </div>

                {/* MOBILE */}

                <div className="form-group">
                  <label htmlFor="mobile">
                    Mobile Number <span>*</span>
                  </label>

                  {hint("mobile")}
                  <input
                    type="tel"
                    id="mobile" required name="mobile" aria-invalid={Boolean(errors.mobile)} aria-describedby={errors.mobile ? "error-mobile" : undefined}
                    placeholder="10-digit mobile number"
                    value={form.mobile}
                    onChange={handleChange}
                    maxLength={20}
                    inputMode="numeric"
                    autoComplete="tel"
                  />
                </div>

                {/* EMAIL */}

                <div className="form-group">
                  <label htmlFor="email">
                    Email Address <span>*</span>
                  </label>

                  {hint("email")}
                  <input
                    type="email"
                    id="email" required name="email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "error-email" : undefined}
                    placeholder="Enter email address"
                    value={form.email}
                    onChange={handleChange}
                    autoComplete="email"
                  />
                </div>

                {/* PASSWORD */}

                <div className="form-group">
                  <label htmlFor="password">
                    Password <span>*</span>
                  </label>

                  {hint("password")}
                  <input
                    type="password"
                    id="password" required name="password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "error-password" : undefined}
                    placeholder="Minimum 6 characters"
                    value={form.password}
                    onChange={handleChange}
                    autoComplete="new-password"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="confirmPassword">Confirm password <span>*</span></label>
                  {hint("confirmPassword")}
                  <input id="confirmPassword" type="password" name="confirmPassword" required
                    aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? "error-confirmPassword" : undefined}
                    autoComplete="new-password" value={form.confirmPassword} onChange={handleChange} />
                </div>

                <div className="form-group">
                  <label htmlFor="joiningDate">Library joining date *</label>
                  {hint("joiningDate")}
                  <input required type="date" id="joiningDate" name="joiningDate" max={new Date(new Date().getTime()+19800000).toISOString().slice(0,10)} value={form.joiningDate} onChange={handleChange}/>
                </div>
                <div className="form-group">
                  <label htmlFor="parentMobile">Parent / guardian contact number *</label>
                  {hint("parentMobile")}
                  <input required type="tel" id="parentMobile" name="parentMobile" inputMode="numeric" maxLength={20} value={form.parentMobile} onChange={handleChange}/>
                </div>
                {/* FATHER NAME */}

                <div className="form-group">
                  <label htmlFor="fatherName">
                    Father's Name <span>*</span>
                  </label>

                  {hint("fatherName")}
                  <input
                    type="text"
                    id="fatherName" required name="fatherName" aria-invalid={Boolean(errors.fatherName)} aria-describedby={errors.fatherName ? "error-fatherName" : undefined}
                    placeholder="Enter father's name"
                    value={form.fatherName}
                    onChange={handleChange}
                  />
                </div>

                {/* MOTHER NAME */}

                <div className="form-group">
                  <label htmlFor="motherName">Mother's Name *</label>
                  {hint("motherName")}

                  <input
                    type="text"
                    id="motherName" name="motherName" required aria-invalid={Boolean(errors.motherName)} aria-describedby={errors.motherName ? "error-motherName" : undefined}
                    placeholder="Enter mother's name"
                    value={form.motherName}
                    onChange={handleChange}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="study-timing">Daily study timing *</label>
                  {hint("preferredShift")}
                  <select
                    id="study-timing"
                    name="preferredShift" aria-invalid={Boolean(errors.preferredShift)} aria-describedby={errors.preferredShift ? "error-preferredShift" : undefined}
                    required
                    value={form.preferredShift}
                    onChange={handleChange}
                  >
                    <option value="">Choose your daily timing</option>
                    {Object.entries(monthlyFees).map(([time, fee]) => (
                      <option key={time} value={time}>{time} · ₹{fee} / month</option>
                    ))}
                  </select>
                </div>
                <p>Pay the full monthly fee for your selected timing to request a seat.</p>
                {/* COURSE */}

                <div className="form-group">
                  <label htmlFor="course">Course *</label>
                  {hint("course")}

                  <input
                    type="text"
                    id="course" name="course" required aria-invalid={Boolean(errors.course)} aria-describedby={errors.course ? "error-course" : undefined}
                    placeholder="e.g. B.Tech CSE"
                    value={form.course}
                    onChange={handleChange}
                  />
                </div>

                {/* ADDRESS */}

                <div className="form-group full-width">
                  <label htmlFor="address">
                    Address <span>*</span>
                  </label>

                  {hint("address")}
                  <textarea
                    id="address" required name="address" aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "error-address" : undefined}
                    placeholder="Enter your complete address"
                    value={form.address}
                    onChange={handleChange}
                    rows="3"
                  />
                </div>
              </div>

              {/* ================= DOCUMENTS ================= */}

              <div className="registration-section-title documents-title">
                <span>02</span>

                <div>
                  <strong>Identity & Documents</strong>

                  <small>Upload your photo and Aadhaar card</small>
                </div>
              </div>

              <div className="document-upload-grid">
                {/* ================= PHOTO ================= */}

                <div className="upload-card" tabIndex={-1} id="upload-photo">
                  {hint("photo")}
                  <div className="upload-card-header">
                    <div className="upload-icon photo-icon">📷</div>

                    <div>
                      <h3>Student Photo *</h3>
                      <p>Passport-size photo</p>
                    </div>
                  </div>

                  {photoPreview ? (
                    <div className="photo-preview-box">
                      <img src={photoPreview} alt="Student preview" />

                      <button
                        type="button"
                        className="change-file-button"
                        onClick={() =>
                          document.getElementById("student-photo")?.click()
                        }
                      >
                        Change Photo
                      </button>
                    </div>
                  ) : (
                    <label htmlFor="student-photo" className="upload-dropzone">
                      <div className="upload-cloud">☁️</div>

                      <strong>Click to upload photo</strong>

                      <span>JPG, JPEG or PNG • Max 2 MB</span>
                    </label>
                  )}

                  <input
                    id="student-photo" aria-invalid={Boolean(errors.photo)} aria-describedby={errors.photo ? "error-photo" : undefined}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png"
                    onChange={handlePhotoChange}
                    className="registration-file-input" required
                  />
                </div>

                {/* ================= AADHAAR DOCUMENT ================= */}

                <div className="upload-card" tabIndex={-1} id="upload-aadhaar">
                  {hint("aadhaar")}
                  <div className="upload-card-header">
                    <div className="upload-icon aadhaar-icon">🪪</div>

                    <div>
                      <h3>Aadhaar Card *</h3>

                      <p>Identity verification document</p>
                    </div>
                  </div>

                  {aadhaar ? (
                    <div className="file-selected-box">
                      {aadhaarPreview ? (
                        <img
                          src={aadhaarPreview}
                          alt="Aadhaar preview"
                          className="aadhaar-preview"
                        />
                      ) : (
                        <div className="pdf-preview">
                          <span>📄</span>
                          <strong>PDF Document</strong>
                        </div>
                      )}

                      <div className="selected-file-info">
                        <strong>{aadhaar.name}</strong>

                        <small>
                          {(aadhaar.size / 1024 / 1024).toFixed(2)} MB
                        </small>
                      </div>

                      <button
                        type="button"
                        className="change-file-button"
                        onClick={() =>
                          document.getElementById("aadhaar-document")?.click()
                        }
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <label
                      htmlFor="aadhaar-document"
                      className="upload-dropzone"
                    >
                      <div className="upload-cloud">🪪</div>

                      <strong>Click to upload Aadhaar</strong>

                      <span>JPG, PNG or PDF • Max 5 MB</span>
                    </label>
                  )}

                  <input
                    id="aadhaar-document" aria-invalid={Boolean(errors.aadhaar)} aria-describedby={errors.aadhaar ? "error-aadhaar" : undefined}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,application/pdf"
                    onChange={handleAadhaarChange}
                    className="registration-file-input" required
                  />
                </div>
              </div>

              <div className="document-note">
                <span>🔒</span>

                <p>
                  Your documents are collected only for library verification and
                  account management.
                </p>
              </div>

              {/* ================= SUBMIT ================= */}

              <button
                type="submit"
                className="primary-button register-submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="login-spinner"></span>
                    Creating Your Account...
                  </>
                ) : (
                  <>
                    Create Library Account
                    <span className="button-arrow">→</span>
                  </>
                )}
              </button>
            </form>

            <div className="auth-divider">
              <span>ALREADY REGISTERED?</span>
            </div>

            <div className="auth-footer">
              <span>Already have an account?</span>

              <Link to="/login">Login →</Link>
            </div>

            <div className="register-security">
              <span>🔐</span>
              <p>Your information is securely protected.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
