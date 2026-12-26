import { Icons } from "@/components/icons";
import type { ReactNode } from "react";

/** Shape of an entry in DATA.hackathons (the list is empty for now, so the home section is hidden). */
export type Hackathon = {
  title: string
  dates: string
  location?: string
  description?: string
  image?: string
  links?: readonly { title: string; href: string; icon?: ReactNode }[]
}
import {
  HomeIcon,
  NotebookPen,
  BookOpenCheck,
  Camera,
  Music,
  FileText,
  FolderGit2,
  LayoutGrid,
  History,
  Globe2,
  UserRound,
  Activity,
} from "lucide-react";

import { ReactLight } from "@/components/ui/svgs/reactLight";
import { NextjsIconDark } from "@/components/ui/svgs/nextjsIconDark";
import { Typescript } from "@/components/ui/svgs/typescript";
import { Nodejs } from "@/components/ui/svgs/nodejs";
import { Python } from "@/components/ui/svgs/python";
import { Postgresql } from "@/components/ui/svgs/postgresql";
import { Docker } from "@/components/ui/svgs/docker";
import { Java } from "@/components/ui/svgs/java";
import { Cplusplus } from "@/components/ui/svgs/cplusplus";

export const DATA = {
  name: "Dhruv Agrawat",
  initials: "DA",
  url: "https://dhruvagrawat.com",
  location: "New Delhi, India",
  locationLink: "https://www.google.com/maps/place/New+Delhi,+Delhi,+India",

  description:
    "Full-Stack Software Engineer, Freelancer, and Startup Builder focused on building scalable web products.",

  summary:
    "I am a Full-Stack Software Engineer with 3+ years of hands-on experience building web applications, automation tools, and startup products. I’ve worked across freelance, startup, and agency environments, contributing to scalable systems using React, Next.js, Node.js, and modern cloud tooling. I also co-founded a tech agency and actively mentor developers.",

  // Served from GitHub until a local /public/me.png is added.
  avatarUrl: "https://github.com/dhruvagrawat.png",

  skills: [
    { name: "React", icon: ReactLight },
    { name: "Next.js", icon: NextjsIconDark },
    { name: "Typescript", icon: Typescript },
    { name: "Node.js", icon: Nodejs },
    { name: "Python", icon: Python },
    { name: "PostgreSQL", icon: Postgresql },
    { name: "Docker", icon: Docker },
    { name: "Java", icon: Java },
    { name: "C++", icon: Cplusplus },
  ],

  // Main links show in the dock; `more: true` links go in the "More" menu.
  navbar: [
    { href: "/", icon: HomeIcon, label: "Home" },
    { href: "/projects", icon: FolderGit2, label: "Projects" },
    { href: "/blogs", icon: NotebookPen, label: "Blog" },
    { href: "/photography", icon: Camera, label: "Photos" },
    { href: "/travel", icon: Globe2, label: "Travel" },
    { href: "/tools", icon: LayoutGrid, label: "Tools" },
    { href: "/articles", icon: FileText, label: "Articles", more: true },
    { href: "/resipy", icon: BookOpenCheck, label: "Recipes", more: true },
    { href: "/music", icon: Music, label: "Music", more: true },
    { href: "/about", icon: UserRound, label: "About", more: true },
    { href: "/status", icon: Activity, label: "Status", more: true },
    { href: "/1999", icon: History, label: "1999 mode", more: true },
  ],

  contact: {
    email: "agrawatdhruv@gmail.com",
    tel: "+91 920-5252-966",
    social: {
      GitHub: {
        name: "GitHub",
        url: "https://github.com/dhruvagrawat",
        icon: Icons.github,
        navbar: true,
      },
      LinkedIn: {
        name: "LinkedIn",
        url: "https://www.linkedin.com/in/dhruvagrawat/",
        icon: Icons.linkedin,
        navbar: true,
      },
      X: {
        name: "X",
        url: "https://x.com/DhruvAgrawat",
        icon: Icons.x,
        navbar: true,
      },
      // Other profiles (from github.com/dhruvagrawat) — not shown in the dock,
      // but listed in structured data so search engines know they're the same person.
      Instagram: {
        name: "Instagram",
        url: "https://www.instagram.com/dhruvagrawat/",
        icon: Icons.globe,
        navbar: false,
      },
      LeetCode: {
        name: "LeetCode",
        url: "https://leetcode.com/dhruvagrawat/",
        icon: Icons.globe,
        navbar: false,
      },
      GeeksforGeeks: {
        name: "GeeksforGeeks",
        url: "https://auth.geeksforgeeks.org/user/dhruvagrawat",
        icon: Icons.globe,
        navbar: false,
      },
      email: {
        name: "Send Email",
        url: "mailto:agrawatdhruv@gmail.com",
        icon: Icons.email,
        navbar: false,
      },
    },
  },

  work: [
    {
      company: "Fractional Co-Founders",
      href: "",
      badges: ["Fractional"],
      location: "Remote",
      title: "Web Engineering · Fractional Co-Founder",
      logoUrl: "",
      start: "April 2026",
      end: "Present",
      description:
        "Fractional co-founder for companies stuck between \u201cwe have traction\u201d and \u201cthis should be working better\u201d. I own the gaps across web engineering, growth, systems and positioning: if it\u2019s unclear I make it clear, and if it\u2019s broken I fix it.",
    },
    {
      company: "Quadcydle",
      href: "https://quadcydle.com",
      badges: ["Co-Founder"],
      location: "New Delhi, India",
      title: "Co-Founder & Software Engineer",
      logoUrl: "",
      start: "June 2023",
      end: "Present",
      description:
        "Co-founded a technology agency focused on building digital solutions for small and remote businesses. Led full-stack development, hiring, mentoring, and delivery of scalable web applications.",
    },
    {
      company: "CData Consulting",
      href: "",
      badges: [],
      location: "Remote (Toronto, Canada)",
      title: "Data Engineer",
      logoUrl: "",
      start: "August 2025",
      end: "May 2026",
      description:
        "Designed and ran data pipelines for ingesting, processing and transforming large datasets on AWS, Snowflake and Apache Airflow. Built and maintained Airflow DAGs, optimised transformations and queries for faster analytical workloads, and monitored workflows for reliability and data integrity.",
    },
    {
      company: "CData Insights",
      href: "",
      badges: [],
      location: "Remote (USA)",
      title: "Software Engineer",
      logoUrl: "",
      start: "January 2025",
      end: "April 2025",
      description:
        "Worked on backend-heavy software systems and contributed to scalable engineering solutions for enterprise use cases.",
    },
    {
      company: "LiveBuy",
      href: "",
      badges: [],
      location: "New Delhi, India",
      title: "Software Engineer",
      logoUrl: "",
      start: "November 2024",
      end: "January 2025",
      description:
        "Built and maintained production features for a commerce platform, working across frontend and backend systems.",
    },
    {
      company: "TICKET'D",
      href: "",
      badges: [],
      location: "Gurugram, India",
      title: "Software Developer",
      logoUrl: "",
      start: "May 2024",
      end: "October 2024",
      description:
        "Worked on a Web3-based ticketing platform, contributing to product features, integrations, and performance optimization.",
    },
    {
      company: "BrutWood",
      href: "",
      badges: [],
      location: "Remote (Canada)",
      title: "Full-Stack Developer",
      logoUrl: "",
      start: "February 2024",
      end: "March 2024",
      description:
        "Designed and built web applications on the MERN stack and Next.js with a cross-functional team. Led a key project that raised user retention by 25%, shipped features that grew site traffic by 20%, and streamlined the process to cut deployment times by 50%.",
    },
    {
      company: "IEEE DTU",
      href: "",
      badges: [],
      location: "New Delhi, India",
      title: "Web Developer Intern",
      logoUrl: "",
      start: "November 2023",
      end: "December 2023",
      description:
        "Designed and built a responsive React website for IEEE DTU members, applying modern UI/UX practices for a more intuitive interface.",
    },
    {
      company: "CodSoft",
      href: "",
      badges: [],
      location: "New Delhi, India",
      title: "Web Development Intern",
      logoUrl: "",
      start: "October 2023",
      end: "October 2023",
      description:
        "Worked on front-end and back-end tasks, building user-friendly web interfaces and optimising application performance.",
    },
    {
      company: "Freelance",
      href: "",
      badges: ["Self-Employed"],
      location: "Remote",
      title: "Freelance Full-Stack Developer",
      logoUrl: "",
      start: "January 2023",
      end: "Present",
      description:
        "Delivered 30+ custom web applications using Next.js, Node.js, MongoDB, and PostgreSQL. Improved performance, responsiveness, and scalability for multiple clients.",
    },
    {
      company: "Alonefield LLC",
      href: "",
      badges: [],
      location: "Remote (Singapore)",
      title: "Full-Stack Developer Intern",
      logoUrl: "",
      start: "February 2023",
      end: "May 2023",
      description:
        "Developed MERN stack applications, collaborated with design teams, and handled production deployments.",
    },
    {
      company: "Clothzaholic",
      href: "",
      badges: ["Founder"],
      location: "New Delhi, India",
      title: "Start-up Founder",
      logoUrl: "",
      start: "October 2021",
      end: "May 2022",
      description:
        "Started under the Delhi government's Entrepreneurship Mindset Curriculum: sold rebranded clothing directly to customers through automated online ordering, and closed with a 25% profit on the initial investment.",
    },
  ],

  education: [
    {
      school: "Guru Gobind Singh Indraprastha University",
      href: "",
      degree: "B.Tech in Computer Science & Engineering",
      logoUrl: "",
      start: "2022",
      end: "2026",
    },
    {
      school: "Rajkiya Pratibha Vikas Vidyalaya, Dwarka",
      href: "",
      degree: "Class XII – PCM + Computer Science",
      logoUrl: "",
      start: "2017",
      end: "2022",
    },
  ],

  // Projects live in content/projects/index.ts (one list for the whole site)

  hackathons: [] as readonly Hackathon[],
} as const;

