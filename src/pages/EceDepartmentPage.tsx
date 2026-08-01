import React from 'react';
import { Link } from 'react-router-dom';

const EceDepartmentPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fff9f0] via-[#fff5ea] to-[#fdf0e2] dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="rounded-2xl border border-[#ecd8bf] dark:border-gray-700 bg-white/95 dark:bg-gray-900/95 p-6 md:p-8 shadow-sm">
          <p className="text-xs uppercase tracking-[0.25em] text-[#a57945] dark:text-amber-300 font-semibold">ECE Department</p>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#8b0000] dark:text-red-400 mt-1">Department Overview</h1>
          <p className="text-sm text-[#6b4e2f] dark:text-gray-300 mt-3 leading-relaxed">
            Department of Electronics and Communication Engineering, RGUKT RK Valley. This portal is built for attendance,
            marks, permissions, analytics, announcements, and student academic workflows.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/login" className="rounded-lg bg-[#8b0000] text-white px-4 py-2 text-sm font-semibold hover:bg-[#740000] transition-colors">
              Go to Student Portal
            </Link>
            <Link to="/faculty-directory" className="rounded-lg border border-[#d8c3a3] dark:border-gray-600 px-4 py-2 text-sm font-semibold text-[#8b0000] dark:text-red-300 hover:bg-[#fff4e8] dark:hover:bg-gray-800 transition-colors">
              Faculty Directory
            </Link>
            <Link to="/privacy-policy" className="rounded-lg border border-[#d8c3a3] dark:border-gray-600 px-4 py-2 text-sm font-semibold text-[#8b0000] dark:text-red-300 hover:bg-[#fff4e8] dark:hover:bg-gray-800 transition-colors">
              Privacy Policy
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-[#ece3d4] dark:border-gray-700 bg-white dark:bg-gray-900 p-5 shadow-sm">
          <h2 className="text-lg font-bold text-[#8b0000] dark:text-red-400">Contact</h2>
          <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">
            RK Valley, Vempalli, Kadapa District, Andhra Pradesh - 516330
          </p>
          <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">
            Email: <a className="text-[#8b0000] dark:text-red-300 hover:underline" href="mailto:hodece@rguktrkv.ac.in">hodece@rguktrkv.ac.in</a>
          </p>
          <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">
            Website: <a className="text-[#8b0000] dark:text-red-300 hover:underline" href="https://www.rguktrkv.ac.in" target="_blank" rel="noopener noreferrer">rguktrkv.ac.in</a>
          </p>
        </section>
      </div>
    </div>
  );
};

export default EceDepartmentPage;
