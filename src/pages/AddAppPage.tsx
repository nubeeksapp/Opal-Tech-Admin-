import React from 'react';
import { AppForm } from '../components/apps/AppForm';

export const AddAppPage: React.FC = () => {
  return <AppForm isEditMode={false} />;
};
