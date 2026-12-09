import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MY_POSTS_PATH, PostForm } from '@/features/blog-editor';
import { Button } from '@/shared/ui/button';
import { PageHeader } from '@/shared/ui/page-header';

export const metadata: Metadata = {
  title: 'Write a post',
  robots: { index: false },
};

/**
 * BLG-01: write a post with a title, body, optional tags (BLG-08) and photos (BLG-10), and save it as
 * a draft or publish it. Rendering (brief section 9): a Client Component form behind the /blog/mine
 * guard; it sends the post straight to the API with the author's cookies.
 */
export default function NewPostPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={MY_POSTS_PATH as Route}>
          <ArrowLeft aria-hidden="true" />
          My posts
        </Link>
      </Button>
      <PageHeader
        title="Write a post"
        description="Save it as a draft to finish later, or publish it for everyone to read."
      />
      <PostForm />
    </main>
  );
}
