<!-- Snapshot of dhruvagrawat/Ed-Tech-platform@main:README.md, 2026-12-10. Regenerate with: node scripts/snapshot-readmes.mjs studynotion -->
# StudyNotion: ed-tech platform (MERN)

An online learning platform where instructors publish courses and students buy them,
stream the lessons and track their progress.

**[▶ Live: studynotion-taupe.vercel.app](https://studynotion-taupe.vercel.app)**

<img src="/projects/studynotion/readme/demo-82bd36.mp4" alt="StudyNotion home page" width="100%" />

## Features

- **Students:** browse the catalogue, buy courses with Razorpay, watch lessons, track progress, rate and review
- **Instructors:** create courses with sections and video lectures, see enrolments and earnings on a dashboard with charts
- **Accounts:** sign-up with email OTP verification, JWT auth, password reset by email, profile pictures on Cloudinary

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 18, Redux Toolkit, React Router, Tailwind CSS, Chart.js, Swiper |
| Backend | Node.js, Express, Mongoose (MongoDB), JWT, Nodemailer |
| Services | Cloudinary (media), Razorpay (payments) |

## Run locally

```bash
npm install && (cd server && npm install)
# create server/.env with the variables below
npm run dev        # React on :3000 and the API together
```

`server/.env`:

```
API_KEY=
API_SECRET=
CLOUD_NAME=
FOLDER_NAME=
JWT_SECRET=
MAIL_HOST=
MAIL_PASS=
MAIL_USER=
MONGODB_URL=
PORT=
RAZORPAY_KEY=
RAZORPAY_SECRET=
```

| Folder | What |
| --- | --- |
| `src/pages` | Home, Catalog, CourseDetails, ViewCourse, Dashboard, auth pages |
| `server/routes` | User, Profile, Course, Payments, Contact |
