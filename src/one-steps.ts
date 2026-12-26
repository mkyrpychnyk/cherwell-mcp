interface OneStepFolder {
  name?: string | null;
  childFolders?: (OneStepFolder | null)[] | null;
  childItems?:
    | ({ name?: string | null; displayName?: string | null; description?: string | null; scope?: string | null } | null)[]
    | null;
}

export interface OneStepTree {
  root?: OneStepFolder | null;
}

export interface OneStep {
  name: string;
  description: string;
  scope: string;
  folder: string;
}

/** Lists the actions of a folder tree by name. Scope owners are left out: they can be personal accounts. */
export function flattenOneSteps({ root }: OneStepTree): OneStep[] {
  const visit = (folder: OneStepFolder, path: string[]): OneStep[] => [
    ...(folder.childItems ?? []).flatMap((item) =>
      item
        ? [
            {
              name: item.displayName || item.name || "Unnamed",
              description: item.description ?? "",
              scope: item.scope ?? "",
              folder: path.join(" / "),
            },
          ]
        : []
    ),
    ...(folder.childFolders ?? []).flatMap((child) =>
      child ? visit(child, child.name ? [...path, child.name] : path) : []
    ),
  ];
  return root ? visit(root, []).sort((a, b) => a.name.localeCompare(b.name)) : [];
}
