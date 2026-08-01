// src/pages/LandingPage.tsx
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, Variants, AnimatePresence } from "framer-motion";
import { GraduationCap } from "lucide-react";
import Logo from "../Assets/rgukt.jpeg";
import aboutImage from "../Assets/hero3.jpeg";
import achievementsImage from "../Assets/hero1.jpg";
import heroimage1 from "../Assets/hero2.jpg";
import heroimage2 from "../Assets/hero3.jpeg";
import heroimage3 from "../Assets/hero1.jpg";
import adithyaAvatar from "../Assets/Adithya.jpg";
import vijayAvatar from "../Assets/Vijay.jpeg";
import vidyaAvatar from "../Assets/vidya.jpeg";
// Hero assets
import department_img from "../Assets/welcom_images/department_img.jpg";
import director_and_co from "../Assets/welcom_images/director_and_co.jpg";
import hero3 from "../Assets/hero3.jpeg";
import department2 from "../Assets/department2.jpg";

// Achievement images
import achievement1 from "../Assets/achivements/avhivement1.jpeg";
import achievement2 from "../Assets/achivements/achivement2.jpeg";
import achievement3 from "../Assets/achivements/achivement3.jpeg";

// Announcement illustration
import announcementIllustration from "../Assets/Announcement-Illustration.png";
import { formatISTDate, formatISTDateTime } from "@/utils/date";

// Lab facility images
import lab1Image from "../Assets/lab_facilities/lab1.jpg";
import lab2Image from "../Assets/lab_facilities/lab2.jpg";
import lab3Image from "../Assets/lab_facilities/lab3.jpg";

// Faculty images - imported directly
import Rafi from "../Assets/rafisir.jpg";
import arunKumarReddy from "../Assets/faculty/arun_kumar_reddy.jpg";
import sudhakarReddy from "../Assets/faculty/sudhakar_reddy.jpg";
import mohammodrafi from "../Assets/faculty/shaik_mohammod_rafi.jpg";
import lakshmiShirisha from "../Assets/faculty/lakshmi_shirisha.jpg";
import lakshmiPrasanna from "../Assets/faculty/lakshmi_prasanna.jpg";
import abdulMunaf from "../Assets/faculty/abdul_munaf.jpg";
import mAnitha from "../Assets/faculty/m_anitha.jpg";
import madhanMohan from "../Assets/faculty/madhan_mohan.jpg";
import mohanRaju from "../Assets/faculty/mohan_raju.jpg";
import naresh from "../Assets/faculty/naresh.jpg";
import pavanKumar from "../Assets/faculty/pavan_kumar.jpg";
import safariBhaskarRao from "../Assets/faculty/safari_bhaskar_rao.jpg";
import shaikRiyazum from "../Assets/faculty/shaik_riyazum.jpg";
import shivaKrishna from "../Assets/faculty/shiva_krishna.jpg";
import krishnamHarinathReddy from "../Assets/faculty/krishnam_harinath_reddy.jpg";
import janardhanReddy from "../Assets/faculty/janardhan_reddy.jpg";
import venkatesulu from "../Assets/faculty/venkatesulu.jpg";
//icon imports
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLocationDot } from "@fortawesome/free-solid-svg-icons";

// NEW: Import the modal components and define the faculty type
import FacultyDetailsModal from "../components/FacultyDetailsModal";
import CreatorsPage from "../components/CreatorsPage";

interface Announcement {
  author: string;
  time: string;
  title: string;
  content: string;
  targetRole: string;
}

// Define the type for the faculty object with added details
interface Faculty {
  name: string;
  title: string;
  image: string;
  email?: string;
  department?: string;
  bio?: string;
  education?: string;
  experience?: string;
  researchAreas?: string[];
  publications?: string[];
  coursesTaught?: string[];
  administrativeRoles?: string[];
}

/** Explicitly typed framer-motion variants */
const floatVariant: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 80, damping: 20, duration: 0.4 },
  },
};

// NEW: Theme switcher component
const ThemeToggle: React.FC = () => {
  const [theme, setTheme] = useState(
    localStorage.getItem("theme") || "light"
  );

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    localStorage.setItem("theme", newTheme);
  };

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  // SVG icons for sun and moon
  const sunIcon = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-6 w-6"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
      />
    </svg>
  );

  const moonIcon = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-6 w-6"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
      />
    </svg>
  );

  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      onClick={toggleTheme}
      className="p-2 rounded-full bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-white hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 shadow-sm hover:shadow ring-1 ring-gray-200 dark:ring-gray-600"
    >
      {theme === "light" ? moonIcon : sunIcon}
    </button>
  );
};

const LandingPage: React.FC = () => {
  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  // State for the faculty details floating window
  const [selectedFaculty, setSelectedFaculty] = useState<Faculty | null>(null);
  const [showModal, setShowModal] = useState(false);

  // NEW state for the Creators page floating window
  const [isCreatorsPageOpen, setIsCreatorsPageOpen] = useState(false);

  // NEW: Ref for the Faculty section to enable scrolling to it
  const facultySectionRef = useRef<HTMLElement>(null);

  const scrollToFaculty = () => {
    facultySectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const fetchAnnouncements = async () => {
      try {
        const response = await fetch(`${apiBase}/public/announcements?scope=landing`);
        if (!response.ok) {
          throw new Error('Failed to fetch announcements');
        }
        const data: Array<Record<string, unknown>> = await response.json();
        const mapped: Announcement[] = data
          .map((a) => ({
            author: (a.author_name as string) || (a.authorName as string) || 'Unknown',
            time: formatISTDateTime((a.created_at as string) || (a.createdAt as string), {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
              hour12: true,
            }),
            title: a.title as string,
            content: a.content as string,
            targetRole: (a.target_role as string) || (a.targetRole as string) || '',
          }))
          .filter((a) => a.targetRole === 'landing');
        setAnnouncements(mapped);
      } catch (error) {
        console.error('Error fetching announcements', error);
      }
    };

    fetchAnnouncements();
  }, [apiBase]);

  // --- Hero slider state ---
  const images = [department_img, director_and_co, hero3];
  // Captions for each image (one caption per image)
  const captions: { title: string; subtitle: string }[] = [
    {
      title: "Our Department",
      subtitle: "Excellence in Electronics and Communication Engineering education and research.",
    },
    {
      title: "Leadership Team",
      subtitle: "Dedicated faculty and administration guiding our students to success.",
    },
    {
      title: "Join Our Community",
      subtitle: "Collaborate, Build and Grow for tomorrow challenges",
    },
  ];

  const [current, setCurrent] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Keep track of resume timers so we can clear them on unmount
  const resumeTimerRef = useRef<number | null>(null);

  // NEW: Ref for the announcements container
  const announcementsRef = useRef<HTMLDivElement>(null);
  const announcementsScrollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % images.length);
  }, [images.length]);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + images.length) % images.length);
  }, [images.length]);

  // Autoplay: always running, pauses temporarily after user interaction
  useEffect(() => {
    if (isPaused) return;
    const id = window.setInterval(() => {
      nextSlide();
    }, 4000);
    return () => window.clearInterval(id);
  }, [nextSlide, isPaused]);

  // Cleanup resume timer on unmount
  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };
  }, []);

  // NEW: Auto-scroll effect for announcements
  const startAnnouncementsScroll = () => {
    if (announcementsRef.current) {
      const announcementsContainer = announcementsRef.current;
      const announcementsHeight = announcementsContainer.scrollHeight - announcementsContainer.clientHeight;

      // Only start scrolling if content overflows
      if (announcementsHeight > 0) {
        announcementsScrollIntervalRef.current = setInterval(() => {
          announcementsContainer.scrollTop += 1;
          // If we reach the end, reset to the top
          if (announcementsContainer.scrollTop >= announcementsHeight) {
            announcementsContainer.scrollTop = 0;
          }
        }, 50); // Adjust speed with this value (lower is faster)
      }
    }
  };

  const stopAnnouncementsScroll = () => {
    if (announcementsScrollIntervalRef.current) {
      clearInterval(announcementsScrollIntervalRef.current);
    }
  };

  useEffect(() => {
    stopAnnouncementsScroll();
    startAnnouncementsScroll();
    return () => stopAnnouncementsScroll();
  }, [announcements]);

  // helper to pause & resume after user interaction
  const pauseThenResume = (delay = 1000) => {
    setIsPaused(true);
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
      resumeTimerRef.current = null;
    }, delay);
  };


  // NEW: handler to manage the modal
  const handleFacultyClick = (faculty: Faculty) => {
    setSelectedFaculty(faculty);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedFaculty(null);
  };

  // UPDATED: Added more details to the faculty list for the modal
  const facultyList: Faculty[] = [
    {
      name: "Mr. Y Arun Kumar Reddy",
      title: "Head of the Department",
      image: arunKumarReddy,
      email: "y.arunkumarreddy@rguktrkv.ac.in",
      bio: "Mr. Y Arun Kumar Reddy serves as the Head of the Department. He has extensive academic experience and has held several key administrative roles within the department.",
      education: "M. Tech. (2009-2011) in Telecommunication Systems Engineering from IIT Kharagpur; B. Tech. (2004-2008) in ECE from VNR Vignana Jyothi Institute of Engineering and Technology, Hyderabad.",
      experience: "Assistant Professor at RGUKT, RK Valley since 2011.",
      researchAreas: ["Wireless communication"],
      coursesTaught: [
        "Electrical Technology", "Analog Communications", "Digital Communications", "Wireless Communications", "Information Theory and Coding", "Probability and Stochastic process", "Electromagnetic Theory and Transmission Lines", "Electronic Devices and Circuits"
      ],
      administrativeRoles: ["Branch Coordinator (2013-14, 2016-17)"]
    },
    {
      name: "Mr. B. V. Sudhakar Reddy",
      title: "Assistant Professor",
      image: sudhakarReddy,
      email: "sudhakar@rguktrkv.ac.in",
      bio: "Mr. B. V. Sudhakar Reddy is an Assistant Professor with a strong background in telecommunications and signal processing. He has significant administrative experience within the university.",
      education: "M. Tech. (2010) in Telecommunication Systems Engineering from IIT Kharagpur; AMIETE (2008) in E&T Engineering from IETE.",
      experience: "Assistant Professor at RGUKT, RK Valley (2010-2016), RGUKT Nuzvid (2016), and currently at RGUKT, RK Valley (since 2016).",
      researchAreas: ["MIMO", "Cognitive Radio", "Software Defined Radio"],
      coursesTaught: [
        "Wireless Communications", "Digital Communications", "Analog Communications", "Analog Electronic Circuits", "Basic Electronics", "Network Theory", "Electrical Technology"
      ],
      administrativeRoles: ["Mess In-charge", "Controller of Examinations In-charge (2014-16)", "Student Welfare Officer (2011-13)"]
    },
    {
      name: "Dr. Shaik Mohammad Rafi B",
      title: "Assistant Professor",
      image: Rafi,
      email: "rafi@rguktrkv.ac.in",
      bio: "Dr. Shaik Mohammad Rafi B is an Assistant Professor in the Department of Electronics and Communications Engineering at RGUKT, RK Valley. He has over 12 years of teaching and research experience with expertise in Machine Learning, Speech & Audio Processing, Image Processing, Brain-Computer Interface, and Robotics.",
      education: "Ph.D. in Electrical Engineering from IIT Hyderabad (2023); M.Tech in Systems and Signal Processing from JNTU Hyderabad (2009-2011); B.E. in Electronics and Communication Engineering from Vasavi College of Engineering, Hyderabad (2005-2009).",
      experience: "Assistant Professor at RGUKT, RK Valley since Nov 2012; Project Associate at IIT Hyderabad (2012); Lecturer at Lords Institute of Engineering & Technology, Hyderabad (2011-2012).",
      researchAreas: [
        "Machine Learning & Deep Learning",
        "Audio and Speech Information Processing",
        "Image Processing",
        "Brain Computer Interface",
        "Robotics"
      ],
      coursesTaught: [
        "Very Large Scale Integrated Circuits",
        "Digital Image Processing",
        "Digital Signal Processing",
        "Signals and Systems",
        "Statistical Signal Processing",
        "Artificial Neural Networks"
      ],
      administrativeRoles: [
        "Additional Campus Placement Incharge (Present)",
        "Branch Coordinator, ECE (2015-16)",
        "Lab Coordinator, ECE (2014-15)"
      ]
    },

    {
      name: "Ms. G. Lakshmi Shireesha",
      title: "Assistant Professor",
      image: lakshmiShirisha,
      email: "glakshmishireesha@rguktrkv.ac.in",
      bio: "Ms. G. Lakshmi Shireesha is an Assistant Professor with expertise in wireless technologies. She has held prominent administrative roles, including serving as the Head of the Department.",
      education: "M.Tech from NIT-Trichy.",
      experience: "Working at RGUKT, RK Valley since 2014.",
      researchAreas: ["Cooperative Communications", "5G and 6G Wireless Technologies"],
      coursesTaught: [
        "Analog Communications", "Basic Electronics", "Digital Communications", "Signals and Systems", "Digital Signal Processing", "Communication Systems-1 & 2", "Mobile Communication", "Wireless Communication"
      ],
      administrativeRoles: ["Head of the Department (2020-2021)", "Department Placement Coordinator", "Assistant Student Welfare Officer"]
    },
    {
      name: "Mr. Janardhan. Reddy",
      title: "Assistant Professor",
      image: janardhanReddy,
      email: "janardhanreddy@rguktrkv.ac.in",
      bio: "Mr. Janardhan Reddy is an Assistant Professor with a background in advanced circuit design and antennas. He has held administrative positions as a Head of the Department at multiple campuses.",
      education: "M.Tech and Ph.D.",
      experience: "Working at RGUKT since 2016.",
      researchAreas: ["EMI/EMC", "Microstrip Antennas"],
      coursesTaught: [
        "Network Theory", "Basic Electrical and Electronics Engineering", "Basic Electronics", "Digital Image Processing", "Digital Logic Design", "Principles of Radar", "Electro Magnetic Engineering", "Radio Frequency and Microwave Engineering", "Antenna Radio Wave Propagation", "Electronic Devices and Circuits"
      ],
      administrativeRoles: ["Skill Development Center Coordinator (2022-present)", "Head of the Department (2019-2022)"]
    },
    {
      name: "Mrs. V Lakshmi Prasanna",
      title: "Assistant Professor",
      image: lakshmiPrasanna,
      email: "vella.prasu@rguktrkv.ac.in",
      bio: "Mrs. V Lakshmi Prasanna is an Assistant Professor specializing in VLSI and embedded systems. She is currently serving in a key administrative role within the university's examination section.",
      education: "M.Tech (2015) in VLSI from JNTU Anantapur; B.Tech (2011) in ECE from JNTU Anantapur.",
      experience: "Assistant Professor at RGUKT-RK Valley since 2021; Assistant Professor & HOD at Sai Rajeswari Institute of Technology (2015-2021).",
      researchAreas: ["VLSI (System Design, Testing & Testability)", "Embedded Systems", "Microprocessors & Microcontrollers"],
      coursesTaught: [
        "Embedded Systems", "Computer Networks", "Microprocessors and Microcontrollers", "Digital Logic Design", "Computer Organisation & Architecture", "Electronic Devices & Circuits", "Probability Theory & Stochastic Processes", "Linear Integrated Circuits"
      ],
      administrativeRoles: ["Associate Controller of Examination (ACOE) (2024-present)"]
    },
    {
      name: "Mr. P. Siva Krishna",
      title: "Assistant Professor",
      image: shivaKrishna,
      email: "psivakrishna@rguktrkv.ac.in",
      bio: "Mr. P. Siva Krishna is an Assistant Professor with a focus on control systems, biomedical applications, and embedded systems. He has contributed to various publications and teaches a wide range of subjects.",
      education: "M.Tech from a college affiliated to ANU (2009); B.Tech (2006).",
      experience: "Over 13 years of teaching experience, including at RVR&JC College of engineering.",
      researchAreas: ["Control Systems", "Biomedical", "Embedded"],
      coursesTaught: [
        "EDC", "AEC", "MEMS", "SC", "CONTROL SYSTEMS", "SS"
      ],
      administrativeRoles: []
    },
    {
      name: "Mr. K. Abdul Munaf",
      title: "Assistant Professor",
      image: abdulMunaf,
      email: "kabdulmunaf@rguktrkv.ac.in",
      bio: "Mr. K. Abdul Munaf is an Assistant Professor with a specialization in VLSI System Design. He is currently pursuing a Ph.D. and has several publications and workshop experiences to his credit.",
      education: "M.Tech in VLSI SYSTEM DESIGN (2011) from JNTU Ananthapur; B.Tech (2008) from JNTU Hyderabad. Currently pursuing Ph.D. from SV University.",
      experience: "Assistant Professor at RGUKT since 2018; previously worked at Ravindra College of Engineering for Women (2011-2018).",
      researchAreas: ["ANALOG & DIGITAL ELECTRONICS", "VLSI", "MICROELECTRONICS"],
      coursesTaught: [
        "MICROCONTROLLERS & APPLICATIONS", "EMBEDDED SYSTEMS", "EMBEDDED REAL TIME SYSTEMS", "MICROPROCESSORS & MICROCONTROLLERS", "DIGITAL IC APPLICATIONS", "LINEAR & DIGITAL IC APPLICATIONS", "ELECTRONIC DEVICES & CIRCUITS", "ELECTONIC CIRCUIT ANALYSIS", "ANALOG ELECTONIC CIRCUITS", "SWITCHING THEORY & LOGIC DESIGN", "ELECTONIC CIRCUIT ANALYSIS & DESIGN", "MICRO ELECTRONIC & MECHANICAL SYSTEMS", "BASIC ELECTRICAL & ELECTRONICS ENGINEERING", "LOW POWER VLSI CIRCUITS & SYSTEMS", "DIGITAL LOGIC DESIGN"
      ],
      administrativeRoles: []
    },
    {
      name: "Mrs. M. Anitha",
      title: "Assistant Professor",
      image: mAnitha,
      email: "manitha@rguktrkv.ac.in",
      bio: "Mrs. M. Anitha is an Assistant Professor with an M.Tech and is pursuing a Ph.D. She has diverse experience at RGUKT-RKV, serving as an Academic Consultant and Guest Faculty before her current role.",
      education: "M.Tech and pursuing Ph.D.",
      experience: "Assistant Professor at RGUKT since 2018; previously Guest Faculty and Academic Assistant.",
      researchAreas: [],
      coursesTaught: [
        "Computer Networks", "Switching Theory and Logic Design", "Control System", "Hardware Description Language", "VLSI System Design", "Basic Electrical and Electronics Engineering", "Basic Electronics", "Digital Image Processing", "Digital Logic Design", "Electronic Devices and Circuits"
      ],
      administrativeRoles: []
    },
    {
      name: "Mr. B Madhan Mohan",
      title: "Head of the Department",
      image: madhanMohan,
      email: "madhan.betharaju@rguktrkv.ac.in",
      bio: "Mr. B Madhan Mohan is the Head of the Department and also the IQAC Associate Coordinator. He is a member of professional bodies like SDIWC and IAENG. His research interests are in Image Processing and Communication Systems.",
      education: "M.Tech.",
      experience: "Working at RGUKT, RK Valley since 2021.",
      researchAreas: ["Image Processing", "Communication Systems"],
      coursesTaught: [
        "Analog Communications", "Digital Communications", "Mobile Communications", "Digital Electronics", "Digital System Design", "Digital Image Processing"
      ],
      administrativeRoles: ["Head of the Department (since 2022)", "IQAC Associate Coordinator (since 2023)"]
    },
    {
      name: "Mr. N Mohan Raju",
      title: "Head of the Department",
      image: mohanRaju,
      email: "nmohanraju@rguktrkv.ac.in",
      bio: "Mr. N Mohan Raju is the Head of the Department at RGUKT-RK Valley since November 2023. He holds an M.Tech and has served as an Associate Controller of Examinations. His research interests include VLSI, Embedded Systems, and IoT.",
      education: "M.Tech.",
      experience: "Working at RGUKT, RK Valley since 2018.",
      researchAreas: ["VLSI", "Embedded systems", "IOT"],
      coursesTaught: [
        "Digital system design", "digital logic design", "VLSI", "Embedded systems", "Microprocessors and microcontrollers", "optical communications", "signals and systems", "Digital signal processing", "Digital IC applications"
      ],
      administrativeRoles: ["Head of the Department (2023-present)", "Associate Controller of Examinations (2021-22)", "NSS Program officer (2015-17)"]
    },
    {
      name: "Mr. R. Pavan kumar",
      title: "Assistant Professor",
      image: pavanKumar,
      email: "rpavankumar@rguktrkv.ac.in",
      bio: "Mr. R. Pavan Kumar is an Assistant Professor with 10 years of teaching experience. His M.Tech is from JNTUCEP. His research areas of interest are Biomedical Signal Processing, Analog & Digital Electronics.",
      education: "M.Tech from JNTUCEP.",
      experience: "10 years of teaching experience at RGUKT RK Valley.",
      researchAreas: ["Bio medical signal processing", "Analog & Digital Electronics"],
      coursesTaught: [
        "Electronic devises and circuits", "Analog electronics and circuits", "signals and systems", "BEEE", "Satellite communication", "Electronics Measurements and instrumentation", "Digital electronics"
      ],
      administrativeRoles: []
    },
    {
      name: "Mr. SAFARI BHASKAR RAO",
      title: "Assistant Professor",
      image: safariBhaskarRao,
      email: "safaribhaskar@rguktrkv.ac.in",
      bio: "Mr. Safari Bhaskar Rao is an Assistant Professor with an M.Tech. He has publications in various journals and has attended several FDPs on topics like VLSI design and 'Outcome Based Education'.",
      education: "M.Tech.",
      experience: "No detailed experience provided in the source data.",
      researchAreas: [],
      coursesTaught: [
        "Electronic Devices and Circuits", "ANALOG AND DIGITAL COMMUNICATION", "Analog Electronics Circuits", "Signal and System"
      ],
      administrativeRoles: []
    },
    {
      name: "Mrs. SHAIK RIAZUM",
      title: "Assistant Professor",
      image: shaikRiyazum,
      email: "riazunshaik@rguktrkv.ac.in",
      bio: "Mrs. Shaik Riazum is an Assistant Professor who joined RGUKT-RKV in Feb 2024. Her research interests are Embedded Systems, Analog & Digital Electronics. She has a publication on 'Microcontroller managed module for Automatic Ventilation of Vehicle Interior'.",
      education: "M.Tech.",
      experience: "4 years in another college (2016-2019) and at RGUKT-RKV since 2024.",
      researchAreas: ["Embedded Systems", "Analog & Digital Electronics"],
      coursesTaught: [
        "Digital Logic Design", "Switching Theory & Logic Design"
      ],
      administrativeRoles: []
    },
    {
      name: "Mr. K. Harinath Reddy",
      title: "Assistant Professor",
      image: krishnamHarinathReddy,
      email: "harinathreddy108@rguktrkv.ac.in",
      bio: "Mr. K. Harinath Reddy is an Assistant Professor with an M.Tech. He has multiple publications and has attended various FDPs, including one on VLSI Design. He is also a member of the Institute for Engineering Research and Publication.",
      education: "M.Tech.",
      experience: [],
      researchAreas: [],
      coursesTaught: [
        "Electronic Devices and Circuits", "Digital signal desigen", "Analog electronic circuits", "Microprocessor and controller", "Embedded systems"
      ],
      administrativeRoles: []
    },
    {
      name: "Mr. Venkatesulu",
      title: "Assistant Professor",
      image: venkatesulu,
      email: "v.sugali7@rguktrkv.ac.in",
      bio: "Mr. S. Venkatesulu is an Assistant Professor with a Ph.D. in ECE (2015) and an M.Tech in Embedded Systems (2008). He has extensive academic and industrial experience, including prior roles as Professor and HOD. He has published a book and numerous international journal papers.",
      education: "Ph.D. (2015) from JNTU, Ananthapur; M.Tech (2008) in Embedded Systems from AITS, JNTU HYD; B.Tech (2004) from MITS, JNTU HYD.",
      experience: "Assistant Professor at RGUKT since 2024; Professor and HOD at AVNIET (2015-2018); other roles as Embedded System Engineer and PCB Design Engineer.",
      researchAreas: [],
      coursesTaught: [
        "Signal Processing", "Computer Networks", "Cellular & Mobile Communication", "Principles of Communications", "Digital Logic Design", "Embedded system", "Microprocessor and Interfacing", "Microprocessor and Micro Controller", "Linear Integrated Digital Circuits", "Digital Data communication", "Pulse and Digital Circuits", "Electronics and Devices circuits", "Optical Communication System", "ARM Architecture"
      ],
      administrativeRoles: ["NAAC Coordinator", "IQAC Director", "NBA work Tier-1 and Tier-2"]
    }
  ];
  // MODIFIED: FacultySection now takes a prop `onFacultyClick`
  const FacultySection: React.FC<{ onFacultyClick: (faculty: Faculty) => void }> = ({ onFacultyClick }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const scrollInterval = useRef<NodeJS.Timeout | null>(null);
    const [scrollDirection, setScrollDirection] = useState<"left" | "right">("right");

    const isMobile = window.innerWidth < 640;
    const cardWidth = isMobile ? 160 : 220;

    const scroll = (direction: "left" | "right") => {
      if (scrollRef.current) {
        if (direction === "left") {
          scrollRef.current.scrollBy({ left: -cardWidth, behavior: "smooth" });
        } else {
          scrollRef.current.scrollBy({ left: cardWidth, behavior: "smooth" });
        }
      }
    };

    useEffect(() => {
      const handleScroll = () => {
        if (scrollRef.current) {
          if (scrollRef.current.scrollLeft + scrollRef.current.clientWidth >= scrollRef.current.scrollWidth - 10) {
            setScrollDirection("left");
          }
          if (scrollRef.current.scrollLeft <= 10) {
            setScrollDirection("right");
          }
        }
      };

      const interval = setInterval(() => {
        scroll(scrollDirection);
      }, isMobile ? 1800 : 1200);

      scrollRef.current?.addEventListener('scroll', handleScroll);

      return () => {
        clearInterval(interval);
        scrollRef.current?.removeEventListener('scroll', handleScroll);
      };
    }, [scrollDirection, isMobile]);

    const startAutoScroll = (direction: "left" | "right") => {
      stopAutoScroll();
      scrollInterval.current = setInterval(() => scroll(direction), 100);
    };

    const stopAutoScroll = () => {
      if (scrollInterval.current) {
        clearInterval(scrollInterval.current);
        scrollInterval.current = null;
      }
    };

    return (
      <motion.section
        ref={facultySectionRef} // ADDED: Ref to this section
        className="bg-gray-50 py-8 px-2 sm:px-8 dark:bg-gray-900"
        variants={floatVariant}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
      >
        <h2 className="text-2xl sm:text-3xl font-bold text-center text-red-700 mb-6">
          Faculty
        </h2>
        <div className="relative max-w-7xl mx-auto">
          <button
            type="button"
            aria-label="Scroll left"
            className="absolute left-0 top-1/2 -translate-y-1/2 z-10 bg-red-700 text-white rounded-full p-2 sm:p-3 shadow-lg opacity-90 hover:opacity-100 hover:scale-105 transition-all duration-200 ring-1 ring-red-300"
            onClick={() => scroll("left")}
            onMouseEnter={() => startAutoScroll("left")}
            onMouseLeave={stopAutoScroll}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <div
            ref={scrollRef}
            className="flex gap-4 sm:gap-6 overflow-x-auto py-2 px-4 sm:px-8"
            style={{
              scrollBehavior: "smooth",
              scrollbarWidth: "none",
              msOverflowStyle: "none",
            }}
          >
            {facultyList.map((fac, i) => (
              <div
                key={i}
                // MODIFIED: Added onClick handler and cursor styles
                onClick={() => onFacultyClick(fac)}
                className={`bg-white dark:bg-gray-800 rounded-xl shadow-sm ring-1 ring-gray-100 dark:ring-gray-700 p-4 sm:p-6 text-center min-w-[160px] sm:min-w-[220px] cursor-pointer hover:scale-[1.03] hover:shadow-md transition-all duration-200`}
              >
                {fac.image ? (
                  <img src={fac.image} alt={fac.name}
                    className="w-16 h-16 sm:w-24 sm:h-24 mx-auto rounded-full mb-4 object-cover ring-2 ring-red-100"
                  />
                ) : (
                  <div
                    className={`w-16 h-16 sm:w-24 sm:h-24 mx-auto bg-gray-200 rounded-full mb-4`}
                  />
                )}
                <h3 className="font-bold text-base sm:text-lg dark:text-white">
                  {fac.name}
                </h3>
                <p className="text-gray-600 text-sm sm:text-base dark:text-gray-400">
                  {fac.title}
                </p>
              </div>
            ))}
          </div>
          <button
            type="button"
            aria-label="Scroll right"
            className="absolute right-0 top-1/2 -translate-y-1/2 z-10 bg-red-700 text-white rounded-full p-2 sm:p-3 shadow-lg opacity-90 hover:opacity-100 hover:scale-105 transition-all duration-200 ring-1 ring-red-300"
            onClick={() => scroll("right")}
            onMouseEnter={() => startAutoScroll("right")}
            onMouseLeave={stopAutoScroll}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        </div>
      </motion.section>
    )
  };

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 100);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const achievementsData = [
    {
      icon: "\uD83C\uDFC6",
      title: "National-Level Hackathon Winners",
      description: "Our student team 'Innovators' secured the first place in the National Smart India Hackathon.",
      image: achievement1
    },
    {
      icon: "\uD83D\uDD2C",
      title: "Patents Filed by Faculty",
      description: "Two of our faculty members have successfully filed patents for their research on IoT-based energy systems.",
      image: achievement2,
    },
    {
      icon: "\uD83D\uDE80",
      title: "Record Placements in 2024",
      description: "The ECE department achieved a record-high placement percentage of 98% in top-tier companies.",
      image: achievement3,
    },
  ];

  const AchievementsCarousel: React.FC = () => {
    const [currentAchievement, setCurrentAchievement] = useState(0);
    const achievementsIntervalRef = useRef<NodeJS.Timeout | null>(null);

    useEffect(() => {
      achievementsIntervalRef.current = setInterval(() => {
        setCurrentAchievement((prev) => (prev + 1) % achievementsData.length);
      }, 4000);

      return () => {
        if (achievementsIntervalRef.current) {
          clearInterval(achievementsIntervalRef.current);
        }
      };
    }, [achievementsData.length]);

    const achievementVariants: Variants = {
      enter: { opacity: 0, scale: 0.95, x: 100 },
      center: { opacity: 1, scale: 1, x: 0 },
      exit: { opacity: 0, scale: 0.95, x: -100 },
    };

    return (
      <div className="relative w-full h-[420px] sm:h-[480px] md:h-[520px] lg:h-[560px] xl:h-[600px] overflow-hidden rounded-2xl shadow-2xl bg-gradient-to-br from-red-100 via-yellow-50 to-blue-100 dark:from-gray-800 dark:via-gray-900 dark:to-gray-800 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentAchievement}
            className="absolute inset-0 flex flex-col justify-center items-center text-center p-4 sm:p-8"
            variants={achievementVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: "spring", stiffness: 200, damping: 25 }}
          >
            <img
              src={achievementsData[currentAchievement].image}
              alt={achievementsData[currentAchievement].title}
              className="w-full h-[180px] sm:h-[260px] md:h-[320px] lg:h-[380px] xl:h-[420px] object-contain rounded-xl shadow-lg mb-4 border-4 border-white dark:border-gray-800"
            />
            <div className="text-5xl mb-2">{achievementsData[currentAchievement].icon}</div>
            <h3 className="text-xl sm:text-2xl font-bold text-red-700 dark:text-yellow-300 mb-1">{achievementsData[currentAchievement].title}</h3>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-base sm:text-lg">{achievementsData[currentAchievement].description}</p>
          </motion.div>
        </AnimatePresence>
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex gap-2">
          {achievementsData.map((_, idx) => (
            <button
              key={idx}
              className={`w-3 h-3 rounded-full transition-colors ${idx === currentAchievement ? "bg-red-700" : "bg-gray-400"
                }`}
              onClick={() => setCurrentAchievement(idx)}
              aria-label={`Show achievement ${idx + 1}`}
            />
          ))}
        </div>
        <div className="absolute top-2 right-2 animate-pulse">
          <svg width="244" height="24" fill="none">
            <circle cx="12" cy="12" r="3" fill="#FBBF24" opacity="0.7" />
            <circle cx="18" cy="6" r="1.5" fill="#F87171" opacity="0.7" />
            <circle cx="6" cy="18" r="1" fill="#60A5FA" opacity="0.7" />
          </svg>
        </div>
      </div>
    );
  };

  const MessageFromHOD: React.FC = () => (
    <motion.div
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-4 transition-colors"
      variants={floatVariant}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
    >
      <h3 className="text-lg font-bold text-red-700 mb-2">Message from the HOD</h3>
      <p className="text-sm text-gray-700 dark:text-gray-300">
        "Our department is a hub of innovation and collaboration. We are committed to nurturing the next generation of engineers and leaders. We encourage every student to explore their potential and contribute to the world of technology."
      </p>
      <div className="mt-4 text-right">
        <p className="font-semibold text-red-700">Dr. V. Prasad</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">Head of Department, ECE</p>
      </div>
    </motion.div>
  );


  return (
    <div className="font-sans bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200 min-h-screen flex flex-col m-0 p-0 transition-colors duration-300">
      {/* HEADER - Sticky Glassmorphic */}
      <header className="sticky top-0 z-50 flex flex-wrap items-center justify-between w-full bg-white/90 dark:bg-gray-900/90 border-b border-gray-200 dark:border-gray-700 shadow-sm px-4 sm:px-8 py-2 sm:py-3 backdrop-blur-md transition-all duration-300">
        {/* Left: Logo + Text */}
        <div className="flex items-center gap-3 sm:gap-6 flex-1 min-w-0">
          <Link to="/" className="flex-shrink-0">
            <img src={Logo} alt="Logo" className="h-10 sm:h-14 w-auto rounded-md shadow-sm ring-1 ring-gray-200 hover:scale-105 transition-transform duration-300" />
          </Link>

          <div className="text-left tracking-wide min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#990000] dark:text-red-500 leading-snug break-words">
              <span className="sm:hidden">
                <span className="text-black dark:text-white">Department of </span>
                <span className="text-[#cc0000]">ECE</span>
              </span>
              <span className="hidden sm:inline">Department of Electronics and Communication Engineering</span>
            </h1>
            <p className="hidden sm:block text-[11px] font-medium text-gray-600 dark:text-gray-400 mt-0.5 leading-snug">
              Constituted under the A.P Govt. Act 18 of 2008 and recognized as per Section 2(f), 12(B) of UGC Act, 1956
            </p>
          </div>
        </div>

        {/* Right: Theme + Login */}
        <div className="flex-shrink-0 flex items-center gap-3 sm:gap-4 pl-2">
          <ThemeToggle />
          <Link
            to="/alumni-signup"
            aria-label="Alumni Sign Up"
            className="flex items-center justify-center px-2.5 sm:px-5 py-2 sm:py-2 border border-red-700 text-red-700 hover:bg-red-50 dark:border-red-500 dark:text-red-400 dark:hover:bg-red-950/40 font-bold rounded-md shadow-sm hover:shadow-md transition-all duration-200 text-[11px] sm:text-sm tracking-wide"
          >
            <GraduationCap className="h-4 w-4 sm:hidden" />
            <span className="hidden sm:inline">Alumni Sign Up</span>
          </Link>
          <Link
            to="/login"
            aria-label="Login"
            className="px-4 sm:px-6 py-1.5 sm:py-2 bg-red-700 hover:bg-red-800 text-white font-bold rounded-md shadow-md hover:shadow-lg transition-all duration-200 text-xs sm:text-sm tracking-wide"
          >
            Login
          </Link>
        </div>
      </header>



      {/* HERO SECTION - Cinematic */}
      <section
        role="region"
        aria-label="Hero carousel"
        className="relative w-full h-[55vw] max-h-[520px] min-h-[280px] overflow-hidden group"
      >
        {/* Sliding images with crossfade */}
        <div className="absolute inset-0">
          {images.map((img, idx) => (
            <div
              key={idx}
              className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${idx === current ? "opacity-100" : "opacity-0"
                }`}
            >
              <img
                src={img}
                alt={`ECE hero ${idx + 1}`}
                className="w-full h-full object-cover scale-105 transition-transform [transition-duration:8000ms] ease-linear"
                style={{ transform: idx === current ? "scale(1.08)" : "scale(1.0)" }}
              />
            </div>
          ))}
        </div>

        {/* Cinematic gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-transparent" />

        {/* Caption overlay */}
        <div className="absolute inset-0 flex flex-col justify-end items-start text-left px-6 sm:px-12 pb-12 sm:pb-16 pointer-events-none">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.7, ease: "easeOut" }}
            >
              <p className="text-red-400 font-bold text-xs sm:text-sm tracking-widest uppercase mb-2 drop-shadow">ECE · RGUKT RK Valley</p>
              <h2 className="text-2xl sm:text-4xl md:text-5xl font-black text-white drop-shadow-2xl mb-2 leading-tight max-w-2xl">
                {captions[current].title}
              </h2>
              <p className="text-sm sm:text-base text-gray-200 font-medium max-w-xl leading-relaxed drop-shadow">
                {captions[current].subtitle}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Left arrow */}
        <button
          type="button"
          onClick={() => { prevSlide(); pauseThenResume(3000); }}
          aria-label="Previous slide"
          className="absolute top-1/2 left-3 sm:left-5 -translate-y-1/2 bg-white/10 hover:bg-white/25 text-white rounded-full p-2 sm:p-3 backdrop-blur-sm border border-white/20 transition-all duration-200 opacity-0 group-hover:opacity-100"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        </button>

        {/* Right arrow */}
        <button
          type="button"
          onClick={() => { nextSlide(); pauseThenResume(3000); }}
          aria-label="Next slide"
          className="absolute top-1/2 right-3 sm:right-5 -translate-y-1/2 bg-white/10 hover:bg-white/25 text-white rounded-full p-2 sm:p-3 backdrop-blur-sm border border-white/20 transition-all duration-200 opacity-0 group-hover:opacity-100"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
        </button>

        {/* Pill indicators */}
        <div className="absolute bottom-5 right-6 flex gap-2">
          {images.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Go to slide ${idx + 1}`}
              onClick={() => { setCurrent(idx); pauseThenResume(3000); }}
              className={`h-1.5 rounded-full transition-all duration-500 ${idx === current ? "w-8 bg-red-500" : "w-2 bg-white/40 hover:bg-white/70"
                }`}
            />
          ))}
        </div>
      </section>

      {/* ANNOUNCEMENTS */}
      <motion.main
        className="flex-grow w-full flex flex-col items-start px-2 sm:px-4 py-4 md:px-16 lg:px-20 xl:px-24"
        variants={floatVariant}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
      >
        <div className="w-full max-w-7xl">
          <div className="md:flex flex-col md:flex-row gap-6 md:gap-8 lg:gap-12 xl:gap-16 items-start">
            <div className="flex-1 min-w-0">
              <h2 className="text-lg sm:text-xl md:text-2xl lg:text-3xl xl:text-4xl font-bold text-red-700 mb-3 lg:mb-4 xl:mb-6 text-left">
                Latest Announcements
              </h2>
              <div
                ref={announcementsRef}
                className="space-y-2 sm:space-y-3 lg:space-y-4 xl:space-y-5 max-h-[280px] lg:max-h-[320px] xl:max-h-[360px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-red-200 scrollbar-track-transparent"
                onMouseEnter={stopAnnouncementsScroll}
                onMouseLeave={startAnnouncementsScroll}
              >
                {announcements.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-gray-400 dark:text-gray-500">
                    <svg className="w-12 h-12 mb-3 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                    </svg>
                    <p className="font-semibold text-sm">No Announcements Yet</p>
                    <p className="text-xs mt-1 opacity-70">Check back later for updates from the department.</p>
                  </div>
                ) : (
                  announcements.map((notice, index) => (
                    <div
                      key={index}
                      className="flex-1 bg-white dark:bg-gray-800 border-l-4 rounded-lg shadow-sm p-2 sm:p-2.5 md:p-3 lg:p-4 xl:p-5 transition-all duration-200 hover:shadow-md hover:-translate-y-[1px] text-left ring-1 ring-gray-100 dark:ring-gray-700"
                      style={{ borderLeftColor: '#E8EAF6' }}
                    >
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-1 gap-1">
                        <span className="font-semibold text-red-700 text-xs sm:text-xs lg:text-sm xl:text-base">
                          {notice.author}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400 lg:text-xs xl:text-sm">
                          {notice.time}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm lg:text-base xl:text-lg font-bold text-gray-800 dark:text-white mb-1">
                        {notice.title}
                      </h3>
                      <p className="text-gray-700 dark:text-gray-300 mb-1 text-xs sm:text-xs lg:text-sm xl:text-base">
                        {notice.content}
                      </p>
                      <a href="#" className="text-xs text-blue-600 hover:underline font-medium lg:text-xs xl:text-sm">View More</a>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="hidden md:block md:w-80 lg:w-96 xl:w-[28rem] 2xl:w-[28rem] flex-shrink-0 flex flex-col justify-center pt-6 md:pt-16 lg:pt-20 xl:pt-24 h-full">
              <img
                src={announcementIllustration}
                alt="Announcement illustration"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </motion.main>
      {/* ABOUT SECTION - Premium Style */}
      <motion.section
        className="relative bg-gradient-to-br from-white to-gray-50 dark:from-gray-800 dark:to-gray-900 py-16 sm:py-24 px-4 sm:px-8 overflow-hidden"
        variants={floatVariant}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
      >
        {/* Decorative blobs */}
        <div className="absolute top-0 right-0 -mr-24 -mt-24 w-96 h-96 bg-red-50 dark:bg-red-900/10 rounded-full blur-3xl opacity-60 pointer-events-none" />
        <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-72 h-72 bg-pink-50 dark:bg-pink-900/5 rounded-full blur-3xl opacity-60 pointer-events-none" />

        <div className="relative max-w-7xl mx-auto grid md:grid-cols-2 gap-10 lg:gap-20 items-center">
          {/* Left: Text */}
          <div className="text-left order-2 md:order-1">
            <span className="inline-block px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded-full text-xs font-bold tracking-widest mb-4 uppercase">Since 2008</span>
            <h2 className="text-3xl md:text-4xl lg:text-5xl font-black text-gray-900 dark:text-white mb-5 leading-tight">
              Shaping the Future of <span className="text-red-700">Electronics</span>
            </h2>
            <p className="text-base text-gray-600 dark:text-gray-300 leading-relaxed mb-8">
              The Department of Electronics and Communication Engineering (ECE) at RGUKT is committed to providing quality education and fostering innovation in Communication Systems, VLSI, Embedded Systems, and Signal Processing.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow">
                <h4 className="font-bold text-lg text-red-700 mb-1">Excellence</h4>
                <p className="text-sm text-gray-500 dark:text-gray-400">In Teaching &amp; Research</p>
              </div>
              <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition-shadow">
                <h4 className="font-bold text-lg text-red-700 mb-1">Innovation</h4>
                <p className="text-sm text-gray-500 dark:text-gray-400">For Global Challenges</p>
              </div>
            </div>
          </div>

          {/* Right: Image with blob effect */}
          <div className="order-1 md:order-2 relative group">
            <div className="absolute inset-0 bg-red-500 rounded-3xl rotate-3 opacity-10 group-hover:rotate-6 transition-transform duration-500 scale-105" />
            <img
              src={department2}
              alt="ECE Department Building"
              className="relative w-full h-auto object-cover rounded-2xl shadow-2xl group-hover:-translate-y-2 transition-transform duration-500"
            />
          </div>
        </div>
      </motion.section>

      {/* LAB FACILITIES SECTION */}
      <motion.section
        className="bg-gray-50 dark:bg-gray-900 py-16 px-4 sm:px-8"
        variants={floatVariant}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
      >
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-3">Lab Facilities</h2>
            <p className="text-gray-500 dark:text-gray-400 max-w-xl mx-auto text-sm">Hands-on experience with state-of-the-art equipment and advanced simulation tools.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {[
              { img: lab1Image, title: "Advanced Electronics Lab", desc: "State-of-the-art equipment for electronics research" },
              { img: lab2Image, title: "VLSI & Embedded Lab", desc: "Cutting-edge VLSI design and embedded systems" },
              { img: lab3Image, title: "Communication Systems Lab", desc: "Modern communication and networking facilities" }
            ].map((lab, idx) => (
              <div key={idx} className="group relative overflow-hidden rounded-2xl shadow-lg transition-all duration-300 hover:shadow-2xl hover:-translate-y-2">
                <img
                  src={lab.img}
                  alt={lab.title}
                  className="w-full h-64 object-cover transition-transform duration-700 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent opacity-70 group-hover:opacity-95 transition-opacity duration-300" />
                <div className="absolute bottom-0 left-0 right-0 p-5">
                  <h3 className="text-lg font-bold text-white mb-1">{lab.title}</h3>
                  <p className="text-sm text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-75">{lab.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* ACHIEVEMENTS SECTION */}
      <motion.section
        className="bg-gray-50 dark:bg-gray-900 py-16 px-2 sm:px-16"
        variants={floatVariant}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: false, amount: 0.2 }}
      >
        <div className="max-w-[1400px] mx-auto flex flex-col items-center">
          <h2 className="text-4xl font-extrabold text-red-700 mb-10 text-center">Department Achievements</h2>
          <div className="w-full flex justify-center">
            <div className="w-full max-w-[1100px]">
              <AchievementsCarousel />
            </div>
          </div>
        </div>
      </motion.section>

      {/* Faculty Section */}
      <FacultySection onFacultyClick={handleFacultyClick} />

      {/* Faculty Modal */}
      {showModal && selectedFaculty && (
        <FacultyDetailsModal
          faculty={selectedFaculty}
          onClose={handleCloseModal}
        />
      )}

      {/* Creators Modal */}
      <CreatorsPage
        isOpen={isCreatorsPageOpen}
        onClose={() => setIsCreatorsPageOpen(false)}
      />

      {/* MEET THE DEVELOPERS SECTION */}
      <motion.section
        className="bg-white dark:bg-gray-800 py-12 px-4 sm:px-8 border-t border-gray-100 dark:border-gray-700"
        variants={floatVariant}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
      >
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-2">Meet the <span className="text-red-700">Developers</span></h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-8">The team behind this platform</p>
          <div className="flex flex-wrap justify-center gap-6 sm:gap-8">
            {[
              {
                name: "Adithya",
                idNumber: "R210725",
                role: "Team Lead & Full Stack Developer",
                avatar: adithyaAvatar,
              },
              {
                name: "Vijay Kumar",
                idNumber: "R210651",
                role: "UI/UX & Full Stack Developer",
                avatar: vijayAvatar,
              },
              {
                name: "Vidya Sagar Reddy",
                idNumber: "R210563",
                role: "Testing & Full Stack Developer",
                avatar: vidyaAvatar,
              },
            ].map((dev, idx) => (
              <div key={idx} className="group flex flex-col items-center">
                <div className="relative mb-3">
                  <img
                    src={dev.avatar}
                    alt={dev.name}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover ring-4 ring-white dark:ring-gray-700 shadow-lg group-hover:ring-red-200 dark:group-hover:ring-red-800 transition-all duration-300 group-hover:scale-105"
                  />
                  <span className="absolute bottom-0 right-0 w-4 h-4 bg-green-400 rounded-full border-2 border-white dark:border-gray-800"></span>
                </div>
                <p className="font-bold text-sm text-gray-800 dark:text-white">{dev.name}</p>
                <p className="text-[11px] font-mono text-gray-500 dark:text-gray-300 mt-0.5">{dev.idNumber}</p>
                <p className="text-xs text-red-600 dark:text-red-400 font-medium mt-0.5">{dev.role}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>


      {/* FOOTER */}
      <footer className="relative bg-gradient-to-br from-red-800 via-red-700 to-red-900 text-white overflow-hidden">
        {/* Decorative top wave */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-400 via-white/40 to-red-400 opacity-50" />
        {/* Background blobs */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-black/10 rounded-full blur-3xl -ml-24 -mb-24 pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-8 pt-12 pb-6">
          {/* Main 4-column grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 mb-10">

            {/* Column 1 — About */}
            <div className="sm:col-span-2 lg:col-span-1">
              <div className="flex items-center gap-3 mb-4">
                <img src={Logo} alt="RGUKT Logo" className="h-12 w-auto rounded-md ring-2 ring-white/30 shadow-lg" />
                <div>
                  <p className="font-extrabold text-sm leading-tight">ECE Dept.</p>
                  <p className="text-xs text-red-200 leading-tight">RGUKT RK Valley</p>
                </div>
              </div>
              <p className="text-sm text-red-100 leading-relaxed mb-4">
                Department of Electronics and Communication Engineering, committed to excellence in education and innovation.
              </p>
              {/* Social */}
              <div className="flex gap-3 mt-2">
                <a href="https://www.linkedin.com/company/department-of-electronics-and-communications-engineering-ece-rgukt-rk-valley/" target="_blank" rel="noopener noreferrer"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center transition-colors ring-1 ring-white/20"
                  aria-label="LinkedIn">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
                </a>
                <a href="mailto:hodece@rguktrkv.ac.in"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/30 flex items-center justify-center transition-colors ring-1 ring-white/20"
                  aria-label="Email">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                </a>
              </div>
            </div>

            {/* Column 2 — Quick Links */}
            <div>
              <h4 className="font-bold text-base mb-4 uppercase tracking-wider text-red-100">Quick Links</h4>
              <ul className="space-y-2 text-sm">
                {[
                  { label: "ECE Department", href: "/ece-department" },
                  { label: "Student Portal", href: "/login" },
                  { label: "Institute ERP", href: "https://www.rguktrkv.ac.in", external: true },
                  { label: "Academic Portal", href: "/academic-portal" },
                  { label: "Faculty Directory", href: "/faculty-directory" },
                  { label: "Privacy Policy", href: "/privacy-policy" },
                  { label: "Terms & Conditions", href: "/terms-and-conditions" },
                ].map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-red-200 hover:text-white transition-colors group"
                      >
                        <svg className="w-3 h-3 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        to={link.href}
                        className="flex items-center gap-2 text-red-200 hover:text-white transition-colors group"
                      >
                        <svg className="w-3 h-3 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3 — Contact */}
            <div>
              <h4 className="font-bold text-base mb-4 uppercase tracking-wider text-red-100">Contact Us</h4>
              <ul className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <svg className="w-4 h-4 mt-0.5 flex-shrink-0 text-red-300" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9z" clipRule="evenodd" /></svg>
                  <span className="text-red-100">RK Valley, Vempalli,<br />Kadapa District, AP - 516330</span>
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 flex-shrink-0 text-red-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                  <a href="mailto:hodece@rguktrkv.ac.in" className="text-red-100 hover:text-white transition-colors break-all">hodece@rguktrkv.ac.in</a>
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 flex-shrink-0 text-red-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" /></svg>
                  <a href="https://rguktrkv.ac.in" target="_blank" rel="noopener noreferrer" className="text-red-100 hover:text-white transition-colors">rguktrkv.ac.in</a>
                </li>
              </ul>
            </div>

            {/* Column 4 — Map */}
            <div>
              <h4 className="font-bold text-base mb-4 uppercase tracking-wider text-red-100">Our Location</h4>
              <div className="w-full h-44 rounded-xl overflow-hidden shadow-xl ring-2 ring-white/20">
                <iframe
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3886.602741995817!2d78.5373097!3d14.3353797!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bb3a24eacd4a67d%3A0x88cc62e6279e1ef0!2sIIIT%20RGUKT%20RK%20VALLEY!5e0!3m2!1sen!2sin!4v1693617600000!5m2!1sen!2sin"
                  width="100%" height="100%"
                  style={{ border: 0 }}
                  allowFullScreen={false}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  title="RGUKT RK Valley Location"
                />
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-white/20 pt-5 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-red-200">
            <p>© {formatISTDate(new Date(), { year: 'numeric' })} Department of ECE, RGUKT RK Valley. All rights reserved.</p>
            <div className="flex gap-4">
              <Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
              <Link to="/terms-and-conditions" className="hover:text-white transition-colors">Terms &amp; Conditions</Link>
              <a href="mailto:hodece@rguktrkv.ac.in" className="hover:text-white transition-colors">Contact Us</a>
            </div>
          </div>
        </div>
      </footer>

    </div >
  );
};

export default LandingPage;
