import {
  Activity, BookOpen, BusFront, CarFront, CircleHelp, Code2, MapPinned,
  Navigation, UsersRound, Network, UserRound, Zap, MonitorPlay, Gauge,
} from "lucide-react";

const roles = [
  { id:"passenger", label:"Passenger", icon:UserRound },
  { id:"driver", label:"Driver app", icon:Navigation },
  { id:"fleet", label:"Fleet operations", icon:BusFront },
] as const;
export type DemoRole = (typeof roles)[number]["id"];

export const workspace = [
  { id:"live", label:"Live tracking", icon:MapPinned },
  { id:"rush", label:"Rush Hour", icon:Zap },
  { id:"capacity", label:"Capacity lab", icon:Activity },
  { id:"architecture", label:"Architecture", icon:Network },
  { id:"research", label:"Industry notes", icon:BookOpen },
  { id:"ride", label:"Ride demo", icon:CarFront },
] as const;

type Props = {
  active:string;
  close:()=>void;
  role?:DemoRole;
  chooseRole?:(role:DemoRole)=>void;
  showRoles?:boolean;
};

export function SidebarLinks({active,role,chooseRole,showRoles=true,close}:Props) {
  return <>
    {showRoles && <>
      <div className="nav-label">Demo roles</div>
      <nav className="side-nav" aria-label="Demo roles">
        {roles.map(({id,label,icon:Icon}) => chooseRole ? (
          <button key={id} type="button" className={"side-link"+(role===id?" active":"")}
            aria-pressed={role===id} aria-label={label} title={label}
            onClick={()=>{chooseRole(id);close();}}>
            <Icon aria-hidden="true"/><span>{label}</span>
          </button>
        ) : (
          <a key={id} className="side-link" href={"#"+id} title={label} aria-label={label} onClick={close}>
            <Icon aria-hidden="true"/><span>{label}</span>
          </a>
        ))}
      </nav>
    </>}
    <div className="nav-label">Workspace</div>
    <nav className="side-nav" aria-label="Workspace">
      <a className="side-link" href="/convoy" title="Convoy" aria-label="Convoy"><UsersRound/><span>Convoy</span></a>
      <a className="side-link" href="/engineering/tour" title="Watch X1 in action" aria-label="Watch X1 in action"><MonitorPlay/><span>Watch X1 in action</span></a>
      <a className="side-link" href="/engineering" title="Engineering" aria-label="Engineering"><Gauge/><span>Engineering</span></a>
      {workspace.map(({id,label,icon:Icon})=>(
        <a key={id} className={"side-link"+(active===id?" active":"")} href={id==="ride"?"#":"#"+id}
          title={label} aria-label={label} aria-current={active===id?"page":undefined}
          onClick={()=>{if (id==="ride") chooseRole?.("passenger");close();}}>
          <Icon aria-hidden="true"/><span>{label}</span>
        </a>
      ))}
    </nav>
    <div className="nav-label">Project</div>
    <nav className="side-nav" aria-label="Project">
      <a className="side-link" href="https://github.com/0xMudit/x1-realtime-tracking/issues" target="_blank" rel="noreferrer" title="Open stories" aria-label="Open stories">
        <CircleHelp aria-hidden="true"/><span>Open stories</span>
      </a>
      <a className="side-link" href="https://github.com/0xMudit/x1-realtime-tracking" target="_blank" rel="noreferrer" title="Source code" aria-label="Source code">
        <Code2 aria-hidden="true"/><span>Source code</span>
      </a>
    </nav>
  </>;
}
