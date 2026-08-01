import React from 'react';
import { Link } from 'react-router-dom';

const AcademicPortalPage: React.FC = () => {
  const cards = [
    {
      title: 'Student Portal',
      description: 'Login to continue with attendance, marks, and other academic modules.',
      href: '/login',
      external: false,
    },
    {
      title: 'Faculty Directory',
      description: 'View faculty members and official contact information.',
      href: '/faculty-directory',
      external: false,
    },
    {
      title: 'Institute Website',
      description: 'Open RGUKT RK Valley official website.',
      href: 'https://www.rguktrkv.ac.in',
      external: true,
    },
    {
      title: 'Privacy Policy',
      description: 'Read portal data and privacy usage guidelines.',
      href: '/privacy-policy',
      external: false,
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fff9f0] via-[#fff5ea] to-[#fdf0e2] dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <section className="rounded-2xl border border-[#ecd8bf] dark:border-gray-700 bg-white/95 dark:bg-gray-900/95 p-6 md:p-8 shadow-sm">
          <p className="text-xs uppercase tracking-[0.25em] text-[#a57945] dark:text-amber-300 font-semibold">ECE Department</p>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#8b0000] dark:text-red-400 mt-1">Academic Portal</h1>
          <p className="text-sm text-[#6b4e2f] dark:text-gray-300 mt-3">
            Entry links for core academic workflows.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((card) =>
            card.external ? (
              <a
                key={card.title}
                href={card.href}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl border border-[#ece3d4] dark:border-gray-700 bg-white dark:bg-gray-900 p-5 shadow-sm hover:shadow-md transition-shadow"
              >
                <h2 className="text-lg font-bold text-[#8b0000] dark:text-red-400">{card.title}</h2>
                <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">{card.description}</p>
              </a>
            ) : (
              <Link
                key={card.title}
                to={card.href}
                className="rounded-xl border border-[#ece3d4] dark:border-gray-700 bg-white dark:bg-gray-900 p-5 shadow-sm hover:shadow-md transition-shadow"
              >
                <h2 className="text-lg font-bold text-[#8b0000] dark:text-red-400">{card.title}</h2>
                <p className="text-sm text-gray-700 dark:text-gray-300 mt-2">{card.description}</p>
              </Link>
            )
          )}
        </section>
      </div>
    </div>
  );
};

export default AcademicPortalPage;
