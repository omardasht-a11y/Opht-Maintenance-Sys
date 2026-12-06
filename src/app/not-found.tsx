import { NotFoundPanel } from "@/components/error-panel";

export default function RootNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <NotFoundPanel homeHref="/" />
    </main>
  );
}
