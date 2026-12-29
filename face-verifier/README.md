## Deploy face attendance

Use a separate Docker service from this repository with root directory `face-verifier`. The image downloads face and presentation-attack detection models during build. Allocate sufficient memory for TensorFlow and PyTorch and test with the library phones before rollout. Set a strong random `FACE_VERIFIER_TOKEN` on this service. Health endpoint: `/health`.

On the library Node backend set `FACE_VERIFIER_URL` to the verifier's private service URL (or HTTPS URL) and `FACE_VERIFIER_TOKEN` to the same secret. Deploy the backend and frontend. Keep the token server-side. The camera requires HTTPS on phones.

In Admin → Students → View → Aadhaar & documents, confirm the current profile photo belongs to the student and approve it. Replacing the photo requires a new approval. In My attendance, students opt in, allow precise location and camera, centre their face for the first capture and move to the indicated side for the second. Existing attendance is returned for repeated successful check-ins.

The verifier processes the profile photo and camera frames in memory. The attendance mark stores the method and reported location, accuracy and server-calculated distance. QR and staff check-in remain available. Device-reported GPS, two camera captures and passive anti-spoofing are signals, not proof of physical presence. Test indoor GPS accuracy, genuine matches, wrong faces, printed photos and replay before enabling this for daily use.
