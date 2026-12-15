import {convoy,ConvoyError,type Board,type Session,type Update} from "./convoy";

type State={board?:Board;session?:Session;error:string;busy:boolean;offline:boolean};
const blank:State={error:"",busy:false,offline:false};
export class RoomClient {
  private state:State=blank;
  private subscribers=new Set<()=>void>();
  private reading=false;
  constructor(private base:string,private remember:(s?:Session)=>void){}
  snapshot=()=>this.state;
  subscribe=(f:()=>void)=>{this.subscribers.add(f);return ()=>{this.subscribers.delete(f);};};
  private patch(changes:Partial<State>){
    this.state={...this.state,...changes};
    this.subscribers.forEach(f=>f());
  }
  reset=(error="")=>{this.remember();this.patch({...blank,error,session:undefined,board:undefined});};
  error=(error:string)=>this.patch({error});
  resume=(session:Session)=>{
    if(session.expires<=Date.now())return this.reset("The convoy expired.");
    this.patch({session});void this.send({action:"read"});
  };
  send=async(u:Update)=>{
    const {session,busy}=this.state;
    const reading=u.action==="read";
    const background=reading||u.action==="fix";
    if(reading && (this.reading || !session))return;
    if(!background && busy)return;
    if(reading)this.reading=true;
    if(!background)this.patch({busy:true,error:""});
    try{
      const result=await convoy(this.base,u,session);
      if(this.state.session!==session)return;
      if(!result.board){this.reset();return result;}
      if(result.session)this.remember(result.session);
      const old=this.state.board;
      if(!old || result.board.version>old.version || (result.board.version===old.version && result.board.now>=old.now))
        this.patch({board:result.board,session:result.session??session,offline:false});
      return result;
    }catch(e){
      if(this.state.session!==session)return;
      const error=e instanceof ConvoyError?e:new ConvoyError("Unable to connect.",0);
      if(session && [403,410].includes(error.code))this.reset(error.message);
      else if(background && (!error.code || error.code>=500 || error.code===429)){
        if(session && session.expires<=Date.now())this.reset("The convoy expired.");
        else this.patch({offline:true});
      }else this.error(error.message);
    }finally{
      if(reading)this.reading=false;
      if(!background)this.patch({busy:false});
    }
  };
}
