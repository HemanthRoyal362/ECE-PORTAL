import React from 'react';
import { Link } from 'react-router-dom';
import { formatISTDate } from '@/utils/date';

const sections: Array<{ title: string; content: string[] }> = [
  {
    title: 'Information We Collect',
    content: [
      'We collect basic profile and academic data required to operate the portal, such as name, email, role, class, section, attendance, marks, and permission requests.',
      'Uploaded documents for approved workflows (for example internships, extracurricular activities, and medical leaves) are stored only for academic process handling.',
    ],
  },
  {
    title: 'How We Use Data',
    content: [
      'To provide student, faculty, HOD, and admin features like attendance tracking, marks management, approvals, analytics, and notifications.',
      'To maintain audit history for important academic updates and ensure accountability for data changes.',
    ],
  },
  {
    title: 'Data Access and Sharing',
    content: [
      'Data is accessible based on role permissions. Users can only access data relevant to their role and assigned responsibilities.',
      'We do not sell personal data. Information is shared only for institutional and academic operations.',
    ],
  },
  {
    title: 'Third-Party Services and Google Integration',
    content: [
      'Alumni users may optionally connect their Google account to schedule mentorship sessions via Google Calendar and Google Meet. When connected, we request access only to create calendar events (calendar.events scope).',
      'Google OAuth tokens are stored securely and used solely to create meeting events on your behalf. We do not read, modify, or delete your existing calendar data.',
      'You may disconnect your Google account at any time from Settings. Upon disconnection, all stored tokens are immediately revoked and permanently deleted from our systems.',
    ],
  },
  {
    title: 'Security and Retention',
    content: [
      'The portal uses authenticated access, role-based authorization, and server-side validation for critical operations.',
      'Data is retained as per institutional requirements and may be archived for compliance and reporting needs.',
    ],
  },
  {
    title: 'Your Rights',
    content: [
      'You may request profile corrections through admin/HOD workflows where applicable.',
      'If you have concerns about data usage, contact the department through official channels listed below.',
    ],
  },
];

const PrivacyPolicy: React.FC = () => {
  const generatedDate = formatISTDate(new Date(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fff9f0] via-[#fff5ea] to-[#fdf0e2] dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <article className="rounded-2xl border border-[#ecd8bf] dark:border-gray-700 bg-white/95 dark:bg-gray-900/95 p-6 md:p-10 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-[#a57945] dark:text-amber-300 font-semibold">ECE Department</p>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#8b0000] dark:text-red-400 mt-1">Privacy Policy</h1>
              <p className="text-sm text-[#6b4e2f] dark:text-gray-300 mt-2">Effective date: {generatedDate}</p>
            </div>
            <Link
              to="/"
              className="rounded-lg border border-[#d8c3a3] dark:border-gray-600 px-4 py-2 text-sm font-semibold text-[#8b0000] dark:text-red-300 hover:bg-[#fff4e8] dark:hover:bg-gray-800 transition-colors"
            >
              Home
            </Link>
          </div>

          <div className="mt-8 space-y-8">
            {sections.map((section, sectionIndex) => (
              <section key={section.title} className={sectionIndex === sections.length - 1 ? '' : 'pb-6 border-b border-[#eee1cf] dark:border-gray-700'}>
                <h2 className="text-xl font-bold text-[#8b0000] dark:text-red-400">{section.title}</h2>
                <div className="mt-3 space-y-3">
                  {section.content.map((line, idx) => (
                    <p key={`${section.title}-${idx}`} className="text-sm md:text-[15px] leading-relaxed text-gray-700 dark:text-gray-300">
                      {line}
                    </p>
                  ))}
                </div>
              </section>
            ))}

            <section className="pt-2">
              <h2 className="text-xl font-bold text-[#8b0000] dark:text-red-400">Contact</h2>
              <p className="text-sm md:text-[15px] leading-relaxed text-gray-700 dark:text-gray-300 mt-3">
                Department of Electronics and Communication Engineering, RGUKT RK Valley
                <br />
                Email: <a className="text-[#8b0000] dark:text-red-300 hover:underline" href="mailto:eceweb@rguktrkv.ac.in">eceweb@rguktrkv.ac.in</a>
              </p>
            </section>
          </div>
        </article>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
