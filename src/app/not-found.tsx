import Link from "next/link";
import { TopBar } from "@/components/top-bar";

export default function NotFound() {
  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <h1 className="text-4xl font-semibold tracking-tight">There&apos;s nothing at this address</h1>
        <Link className="btn mt-6" href="/">Go to the start</Link>
      </main>
    </>
  );
}
