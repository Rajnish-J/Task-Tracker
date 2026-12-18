import { redirect } from "next/navigation";

import { EmptyWorkspace } from "@/components/empty-workspace";
import { getProjects } from "@/lib/data";
import { getSpaceContext } from "@/lib/space";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const projects = await getProjects(await getSpaceContext());

  if (projects[0]) {
    redirect(`/projects/${projects[0].id}`);
  }

  return <EmptyWorkspace />;
}
