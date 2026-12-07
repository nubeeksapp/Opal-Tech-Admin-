import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AppForm } from '../components/apps/AppForm';
import { usePosts } from '../context/PostsContext';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import type { Post } from '../types/database';

export const EditAppPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { getPostById } = usePosts();
  const [post, setPost] = useState<Post | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadPost() {
      if (!id) {
        setError('No app ID provided.');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const { data, error: fetchErr } = await getPostById(id);
        if (!isMounted) return;

        if (fetchErr || !data) {
          setError(fetchErr || 'App entry not found in database.');
        } else {
          setPost(data);
        }
      } catch (err: any) {
        if (!isMounted) return;
        setError(err?.message || 'Failed to load app entry.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadPost();

    return () => {
      isMounted = false;
    };
  }, [id, getPostById]);

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto pb-12">
        <div className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="app-card p-6 space-y-6">
          <Skeleton className="h-[175px] w-full rounded-[14px]" />
          <Skeleton className="h-11 w-full" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
          <Skeleton className="h-[430px] w-full" />
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyState
          title="App Entry Not Found"
          description={error || `Could not find an app with ID "${id}". It may have been deleted or does not exist.`}
          action={
            <Link to="/apps">
              <Button variant="secondary">Back to Manage Apps</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return <AppForm initialPost={post} isEditMode={true} />;
};
