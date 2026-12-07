import { id } from "@/lib/i18n/id";

export default function HomePage() {
  return (
    <>
      <h1>{id.appName}</h1>
      <p>{id.tagline}</p>
    </>
  );
}
