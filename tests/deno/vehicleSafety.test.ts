import {assertEquals,assertThrows} from 'jsr:@std/assert';
import {validateVehicleSubmission,VEHICLE_CHECKS,verifiedVehiclePass,isVehicleCheckWindow} from '../../base44/shared/vehicleSafety.ts';
const input={vehicle_registration:'ABC123',current_kms:2500,answers:Object.fromEntries(VEHICLE_CHECKS.map(k=>[k,true])),acknowledged:true,worker_signature:'Test Worker',safe_to_operate:true};
Deno.test('vehicle check requires every explicit answer and never passes a failed item',()=>{
 assertEquals(validateVehicleSubmission(input,'Test Worker').inspection_result,'Successful');
 assertThrows(()=>validateVehicleSubmission({...input,answers:{}},'Test Worker'));
 assertThrows(()=>validateVehicleSubmission({...input,answers:{...input.answers,tyres_pressure:false}},'Test Worker'));
 assertThrows(()=>validateVehicleSubmission({...input,safe_to_operate:false},'Test Worker'));
 assertEquals(validateVehicleSubmission({...input,safe_to_operate:false,hazards_defects:'tyre flat',control_action:'vehicle isolated'},'Test Worker').inspection_result,'Unsuccessful');
});
Deno.test('only a recent exact inspection by the right employee counts, and a later failure invalidates a pass',()=>{
 const shift={id:'s',tenant_id:'tenant',staff_profile_id:'p',date:'2026-12-21',start_time:'08:00',end_time:'10:00',status:'Scheduled'};
 const pass={...validateVehicleSubmission(input,'Test Worker'),id:'one',tenant_id:'tenant',shift_id:'s',staff_id:'p',staff_user_id:'u',recorded_via:'worker_self_service_v1',signed_at:'2026-12-20T21:30:00Z'};
 assertEquals(isVehicleCheckWindow(shift,Date.parse(pass.signed_at)),true);
 assertEquals(verifiedVehiclePass(shift,[pass],'u'),true);
 assertEquals(verifiedVehiclePass(shift,[{...pass,staff_user_id:'other'}],'u'),false);
 assertEquals(verifiedVehiclePass(shift,[{...pass,recorded_via:undefined}],'u'),false);
 assertEquals(verifiedVehiclePass(shift,[pass,{...pass,id:'two',signed_at:'2026-12-20T21:45:00Z',inspection_result:'Unsuccessful',safe_to_operate:false}],'u'),false);
});
