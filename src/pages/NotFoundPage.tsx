import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/Button';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="app-card max-w-md w-full p-8 text-center space-y-5 border-[#1E2638] shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-[#0D1322] border border-[#1E2638] flex items-center justify-center text-[#FFD60A] mx-auto shadow-md">
          <Compass className="w-8 h-8" />
        </div>

        <div>
          <span className="text-xs uppercase font-mono tracking-widest text-[#FFD60A] font-semibold">
            Error 404
          </span>
          <h1 className="text-white text-2xl font-bold tracking-tight mt-1">
            Page Not Found
          </h1>
          <p className="text-[#8A93A8] text-sm mt-2 leading-relaxed">
            The page you requested does not exist or has been moved within the admin portal.
          </p>
        </div>

        <div className="pt-2 flex justify-center gap-3">
          <Link to="/">
            <Button variant="primary" className="flex items-center gap-2">
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
