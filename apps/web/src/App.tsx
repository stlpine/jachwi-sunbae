import { Button } from "@/components/ui/button";

export function App() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-4 py-8">
      <h1 className="text-2xl font-bold">자취선배</h1>
      <Button size="lg" className="w-full">
        계약서 사진 올리기
      </Button>
    </main>
  );
}
