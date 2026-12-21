import { localTime, shiftEnd, hours } from './personalReminders.ts';
export const VEHICLE_CHECKS=['tyres_pressure','lights_indicators','brakes_steering','windscreen_mirrors','seatbelts_restraints','fuel_warning_lights','first_aid_fire_equipment'];
export function isVehicleCheckWindow(shift:any,now:number){
 const start=localTime(shift.date,shift.start_time),end=shiftEnd(shift);
 return ['Scheduled','In Progress'].includes(shift.status)&&start!==null&&end!==null&&start-now<=2*hours&&end>=now;
}
export function latestVehicleCheck(shift:any,checks:any[],userId?:string){
 if(!shift?.id||!shift.staff_profile_id)return null;
 const matched=checks.filter(c=>c.tenant_id===shift.tenant_id&&c.shift_id===shift.id&&c.staff_id===shift.staff_profile_id&&c.staff_user_id&&(!userId||c.staff_user_id===userId)&&c.recorded_via==='worker_self_service_v1'&&Number.isFinite(Date.parse(c.signed_at))).sort((a,b)=>String(b.signed_at).localeCompare(String(a.signed_at))||String(b.id).localeCompare(String(a.id)));
 if(matched.length>1&&matched[0].signed_at===matched[1].signed_at)return {...matched[0],inspection_result:'Unsuccessful',safe_to_operate:false};
 return matched[0]||null;
}
export function verifiedVehiclePass(shift:any,checks:any[],userId?:string){
 const latest=latestVehicleCheck(shift,checks,userId);
 if(!latest)return false;
 const start=localTime(shift.date,shift.start_time),end=shiftEnd(shift),signed=Date.parse(latest.signed_at);
 return start!==null&&end!==null&&signed>=start-2*hours&&signed<=end&&latest.inspection_result==='Successful'&&latest.safe_to_operate===true&&VEHICLE_CHECKS.every(k=>latest[k]===true)&&!!latest.worker_signature&&!!latest.vehicle_registration;
}
export function validateVehicleSubmission(body:any,fullName:string){
 const plate=typeof body.vehicle_registration==='string'?body.vehicle_registration.trim().toUpperCase():'';
 const kms=body.current_kms;
 if(!/^[A-Z0-9 -]{1,15}$/.test(plate)||!/[A-Z0-9]/.test(plate)||typeof kms!=='number'||!Number.isFinite(kms)||kms<0||kms>2000000)throw new Error('Enter the vehicle registration and actual odometer reading.');
 if(!body.answers||VEHICLE_CHECKS.some(k=>typeof body.answers[k]!=='boolean'))throw new Error('Record an explicit Yes or No for every inspection item.');
 if(body.worker_signature!==fullName||body.acknowledged!==true)throw new Error('Confirm the inspection personally and type your recorded name.');
 if(typeof body.safe_to_operate!=='boolean')throw new Error('Choose whether the vehicle is safe to operate.');
 const allYes=VEHICLE_CHECKS.every(k=>body.answers[k]===true);
 if(body.safe_to_operate&&!allYes)throw new Error('A failed inspection cannot be recorded as safe to operate.');
 const hazards=typeof body.hazards_defects==='string'?body.hazards_defects.trim():'',control=typeof body.control_action==='string'?body.control_action.trim():'';
 if(hazards.length>2000||control.length>2000)throw new Error('Keep inspection notes within 2,000 characters.');
 if(!body.safe_to_operate&&(!hazards||!control))throw new Error('Record the defect and the control/isolation action.');
 return {vehicle_registration:plate,current_kms:kms,...Object.fromEntries(VEHICLE_CHECKS.map(k=>[k,body.answers[k]])),hazards_defects:hazards,control_action:control,safe_to_operate:body.safe_to_operate,inspection_result:body.safe_to_operate&&allYes?'Successful':'Unsuccessful',worker_signature:fullName};
}
