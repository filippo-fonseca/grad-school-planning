import { Contours, Logo } from "@/components/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col p-6 sm:p-10">
        <Logo />
        <div className="m-auto w-full max-w-sm py-12">{children}</div>
      </div>
      <div className="relative hidden overflow-hidden bg-accent text-on-accent lg:block">
        <Contours seed="welcome" className="absolute inset-0 size-full" />
      </div>
    </main>
  );
}
