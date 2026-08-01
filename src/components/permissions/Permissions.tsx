import React, { useEffect, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import Internships from '@/components/internships/Internships';
import Extracurriculars from '@/components/extracurriculars/Extracurriculars';
import MedicalLeaves from '@/components/medicalLeaves/MedicalLeaves';

type PermissionTab = 'internships' | 'extracurriculars' | 'medical-leaves';

interface PermissionsProps {
  initialTab?: PermissionTab;
}

const Permissions: React.FC<PermissionsProps> = ({ initialTab = 'internships' }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<PermissionTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const description = user?.role === 'student'
    ? 'Submit and track internship / extra-curricular / medical leave requests.'
    : 'Review and approve internship / extra-curricular / medical leave requests.';

  return (
    <div className="min-h-screen w-full px-4 sm:px-6 md:px-8 py-6" style={{ background: '#fbf4ea' }}>
      <div className="mx-auto w-full max-w-[1600px] space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#8b0000]">Permissions</h1>
          <p className="text-sm text-[#a52a2a]">{description}</p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as PermissionTab)}
          className="space-y-4"
        >
          <TabsList className="grid w-full grid-cols-3 bg-[#fde8e6] border border-[#e7c9c5]">
            <TabsTrigger
              value="internships"
              className="text-[#8b0000] font-semibold data-[state=active]:bg-white data-[state=active]:text-[#8b0000]"
            >
              Internships
            </TabsTrigger>
            <TabsTrigger
              value="extracurriculars"
              className="text-[#8b0000] font-semibold data-[state=active]:bg-white data-[state=active]:text-[#8b0000]"
            >
              Extra-Curricular
            </TabsTrigger>
            <TabsTrigger
              value="medical-leaves"
              className="text-[#8b0000] font-semibold data-[state=active]:bg-white data-[state=active]:text-[#8b0000]"
            >
              Medical Leave
            </TabsTrigger>
          </TabsList>

          <TabsContent value="internships" className="mt-0">
            <Internships embedded />
          </TabsContent>

          <TabsContent value="extracurriculars" className="mt-0">
            <Extracurriculars embedded />
          </TabsContent>

          <TabsContent value="medical-leaves" className="mt-0">
            <MedicalLeaves embedded />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Permissions;
