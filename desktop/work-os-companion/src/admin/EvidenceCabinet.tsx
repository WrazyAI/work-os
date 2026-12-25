import { ArrowUpRight, Files } from "lucide-react";
import { PersonPrint } from "./DispatchArt";
import { evidenceSourceLabel, type EvidenceFolder } from "./evidenceModel";
import { Button } from "../ui/Button";

/** Folders drawn at once. The page keeps the number, so coming back from a
 * later folder still finds it. */
export const FOLDER_PAGE = 48;

export const folderCount = (folder: Pick<EvidenceFolder, "count">, capped: boolean) => folder.count === null ? null
  : `${folder.count.toLocaleString("en-US")}${capped ? "+" : ""} ${folder.count === 1 && !capped ? "record" : "records"}`;

export function FolderFace({ folder }: { folder: Pick<EvidenceFolder, "personId" | "name"> }) {
  return folder.personId
    ? <PersonPrint personId={folder.personId} name={folder.name} />
    : <span className="cf-face is-files"><Files size={22} aria-hidden /></span>;
}

/** The same record, filed by person. Nothing uncredited sits in a person's
 * folder: automation and unknown actors have one of their own. */
export default function EvidenceCabinet({ folders, capped, limit, onMore, onOpen }: { folders: EvidenceFolder[]; capped: boolean; limit: number; onMore: () => void; onOpen: (folder: EvidenceFolder) => void }) {
  const people = folders.filter((folder) => folder.personId);
  // The shared folder closes the drawer, but never hides behind Show more.
  const shown = [...people.slice(0, limit), ...folders.filter((folder) => !folder.personId)];
  return <>
    <ul className="cf-cabinet" aria-label="Employee folders">
      {shown.map((folder) => (
        <li key={folder.key}>
          <button type="button" className="cf-folder" data-paper={folder.paper} data-folder={folder.key} onClick={() => onOpen(folder)}>
            <span className="cf-tab">
              <FolderFace folder={folder} />
              {folderCount(folder, capped) ? <span className="cf-count">{folderCount(folder, capped)}</span> : null}
            </span>
            <span className="cf-pocket">
              <b data-long={folder.name.length > 22 || undefined}>{folder.name}</b>
              <span>{folder.role ?? "No role recorded"}</span>
              <span className="cf-pocket-foot"><span>{folder.sources.map(evidenceSourceLabel).join(" · ") || "Open folder"}</span><ArrowUpRight size={19} aria-hidden /></span>
            </span>
          </button>
        </li>
      ))}
    </ul>
    {people.length > limit ? <Button onClick={onMore}>Show {Math.min(FOLDER_PAGE, people.length - limit)} more of {people.length} folders</Button> : null}
  </>;
}
