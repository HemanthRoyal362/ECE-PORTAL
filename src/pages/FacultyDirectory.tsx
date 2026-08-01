import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import Rafi from '../Assets/rafisir.jpg';
import arunKumarReddy from '../Assets/faculty/arun_kumar_reddy.jpg';
import sudhakarReddy from '../Assets/faculty/sudhakar_reddy.jpg';
import mohammodrafi from '../Assets/faculty/shaik_mohammod_rafi.jpg';
import lakshmiShirisha from '../Assets/faculty/lakshmi_shirisha.jpg';
import lakshmiPrasanna from '../Assets/faculty/lakshmi_prasanna.jpg';
import abdulMunaf from '../Assets/faculty/abdul_munaf.jpg';
import mAnitha from '../Assets/faculty/m_anitha.jpg';
import madhanMohan from '../Assets/faculty/madhan_mohan.jpg';
import mohanRaju from '../Assets/faculty/mohan_raju.jpg';
import pavanKumar from '../Assets/faculty/pavan_kumar.jpg';
import safariBhaskarRao from '../Assets/faculty/safari_bhaskar_rao.jpg';
import shaikRiyazum from '../Assets/faculty/shaik_riyazum.jpg';
import shivaKrishna from '../Assets/faculty/shiva_krishna.jpg';
import krishnamHarinathReddy from '../Assets/faculty/krishnam_harinath_reddy.jpg';
import janardhanReddy from '../Assets/faculty/janardhan_reddy.jpg';
import venkatesulu from '../Assets/faculty/venkatesulu.jpg';

type FacultyMember = {
  name: string;
  designation: string;
  email: string;
  image: string;
};

const facultyMembers: FacultyMember[] = [
  { name: 'Mr. Y Arun Kumar Reddy', designation: 'Head of the Department', email: 'y.arunkumarreddy@rguktrkv.ac.in', image: arunKumarReddy },
  { name: 'Mr. B. V. Sudhakar Reddy', designation: 'Assistant Professor', email: 'sudhakar@rguktrkv.ac.in', image: sudhakarReddy },
  { name: 'Dr. Shaik Mohammad Rafi B', designation: 'Assistant Professor', email: 'rafi@rguktrkv.ac.in', image: Rafi },
  { name: 'Mr. Shaik Mohammod Rafi', designation: 'Assistant Professor', email: 'rafi@rguktrkv.ac.in', image: mohammodrafi },
  { name: 'Ms. G. Lakshmi Shireesha', designation: 'Assistant Professor', email: 'glakshmishireesha@rguktrkv.ac.in', image: lakshmiShirisha },
  { name: 'Mr. Janardhan Reddy', designation: 'Assistant Professor', email: 'janardhanreddy@rguktrkv.ac.in', image: janardhanReddy },
  { name: 'Mrs. V Lakshmi Prasanna', designation: 'Assistant Professor', email: 'vella.prasu@rguktrkv.ac.in', image: lakshmiPrasanna },
  { name: 'Mr. P. Siva Krishna', designation: 'Assistant Professor', email: 'psivakrishna@rguktrkv.ac.in', image: shivaKrishna },
  { name: 'Mr. K. Abdul Munaf', designation: 'Assistant Professor', email: 'kabdulmunaf@rguktrkv.ac.in', image: abdulMunaf },
  { name: 'Mrs. M. Anitha', designation: 'Assistant Professor', email: 'manitha@rguktrkv.ac.in', image: mAnitha },
  { name: 'Mr. B Madhan Mohan', designation: 'Head of the Department', email: 'madhan.betharaju@rguktrkv.ac.in', image: madhanMohan },
  { name: 'Mr. N Mohan Raju', designation: 'Head of the Department', email: 'nmohanraju@rguktrkv.ac.in', image: mohanRaju },
  { name: 'Mr. R. Pavan Kumar', designation: 'Assistant Professor', email: 'rpavankumar@rguktrkv.ac.in', image: pavanKumar },
  { name: 'Mr. Safari Bhaskar Rao', designation: 'Assistant Professor', email: 'safaribhaskar@rguktrkv.ac.in', image: safariBhaskarRao },
  { name: 'Mrs. Shaik Riazum', designation: 'Assistant Professor', email: 'riazunshaik@rguktrkv.ac.in', image: shaikRiyazum },
  { name: 'Mr. K. Harinath Reddy', designation: 'Assistant Professor', email: 'harinathreddy108@rguktrkv.ac.in', image: krishnamHarinathReddy },
  { name: 'Mr. Venkatesulu', designation: 'Assistant Professor', email: 'v.sugali7@rguktrkv.ac.in', image: venkatesulu },
];

const FacultyDirectory: React.FC = () => {
  const [search, setSearch] = useState('');

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return facultyMembers;
    return facultyMembers.filter((member) =>
      `${member.name} ${member.designation} ${member.email}`.toLowerCase().includes(query)
    );
  }, [search]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fff9f0] via-[#fff5ea] to-[#fdf0e2] dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 py-10 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-[#ecd8bf] dark:border-gray-700 bg-white/95 dark:bg-gray-900/95 p-6 md:p-8 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-[#a57945] dark:text-amber-300 font-semibold">ECE Department</p>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#8b0000] dark:text-red-400 mt-1">Faculty Directory</h1>
              <p className="text-sm text-[#6b4e2f] dark:text-gray-300 mt-2">
                Department faculty members and official contacts.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                to="/"
                className="rounded-lg border border-[#d8c3a3] dark:border-gray-600 px-4 py-2 text-sm font-semibold text-[#8b0000] dark:text-red-300 hover:bg-[#fff4e8] dark:hover:bg-gray-800 transition-colors"
              >
                Home
              </Link>
            </div>
          </div>

          <div className="mt-5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, designation, or email..."
              className="w-full rounded-xl border border-[#dec7a5] dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-3 text-sm text-gray-800 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-[#8b0000]/25 dark:focus:ring-red-500/30"
            />
            <p className="mt-2 text-xs text-gray-600 dark:text-gray-400">
              Showing {filteredMembers.length} of {facultyMembers.length} members
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredMembers.map((member) => (
            <article
              key={`${member.name}-${member.email}`}
              className="rounded-xl border border-[#ece3d4] dark:border-gray-700 bg-white dark:bg-gray-900 p-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-3">
                <img
                  src={member.image}
                  alt={member.name}
                  className="h-16 w-16 rounded-full object-cover ring-2 ring-[#f2dfc5] dark:ring-gray-700"
                />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#8b0000] dark:text-red-400 leading-tight">{member.name}</h2>
                  <p className="text-xs text-[#6b4e2f] dark:text-gray-300 mt-1">{member.designation}</p>
                </div>
              </div>

              <a
                href={`mailto:${member.email}`}
                className="mt-3 block text-xs text-[#8b0000] dark:text-red-300 hover:underline break-all"
              >
                {member.email}
              </a>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};

export default FacultyDirectory;
