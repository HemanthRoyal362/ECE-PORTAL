import React from 'react';
import { Link } from 'react-router-dom';
import { formatISTDate } from '@/utils/date';

const sections: Array<{ title: string; content: string[] }> = [
  {
    title: 'Acceptance of Terms',
    content: [
      'By accessing or using the ECE Department Portal ("Portal"), you agree to be bound by these Terms and Conditions. If you do not agree, you must not use the Portal.',
      'These terms apply to all users including students, faculty, HODs, administrators, and alumni.',
    ],
  },
  {
    title: 'User Accounts and Access',
    content: [
      'You are responsible for maintaining the confidentiality of your login credentials and for all activities that occur under your account.',
      'Access to features is determined by your assigned role (student, faculty, HOD, admin, alumni). You must not attempt to access data or features beyond your authorized role.',
      'The department reserves the right to suspend or terminate accounts that violate these terms or compromise portal security.',
    ],
  },
  {
    title: 'Acceptable Use',
    content: [
      'The Portal is intended solely for academic, departmental, and professional networking purposes related to the ECE Department at RGUKT RK Valley.',
      'You must not use the Portal to upload harmful, offensive, or misleading content, or to harass, impersonate, or spam other users.',
      'Automated scraping, data extraction, or unauthorized API access is strictly prohibited.',
    ],
  },
  {
    title: 'Alumni Network and Mentorship',
    content: [
      'Alumni features including mentorship requests, job postings, referral requests, events, and contributions are provided to foster professional connections between alumni and current students.',
      'Mentorship sessions scheduled via Google Meet are subject to Google\'s own Terms of Service. The Portal facilitates scheduling but is not responsible for the availability or conduct of third-party services.',
      'Alumni and students are expected to maintain professional conduct in all interactions facilitated through the Portal.',
    ],
  },
  {
    title: 'Third-Party Integrations',
    content: [
      'The Portal integrates with third-party services such as Google Calendar and Google Meet for scheduling features. By connecting your Google account, you authorize the Portal to create calendar events and generate meeting links on your behalf.',
      'You may disconnect third-party integrations at any time through Settings. Upon disconnection, stored tokens are revoked and deleted.',
      'The Portal does not access data beyond the specific scopes you authorize (e.g., calendar event creation only).',
    ],
  },
  {
    title: 'Content and Intellectual Property',
    content: [
      'Content uploaded to the Portal (documents, announcements, study materials) remains the intellectual property of the respective authors or the institution.',
      'By uploading content, you grant the department a non-exclusive right to display and distribute it within the Portal for academic purposes.',
    ],
  },
  {
    title: 'Limitation of Liability',
    content: [
      'The Portal is provided "as is" without warranties of any kind, express or implied. The department does not guarantee uninterrupted or error-free operation.',
      'The department is not liable for any damages arising from the use or inability to use the Portal, including loss of data or unauthorized access resulting from user negligence.',
    ],
  },
  {
    title: 'Changes to Terms',
    content: [
      'The department reserves the right to modify these terms at any time. Continued use of the Portal after changes constitutes acceptance of the updated terms.',
      'Users will be notified of significant changes through portal announcements.',
    ],
  },
];

const TermsAndConditions: React.FC = () => {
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
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#8b0000] dark:text-red-400 mt-1">Terms &amp; Conditions</h1>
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

export default TermsAndConditions;
