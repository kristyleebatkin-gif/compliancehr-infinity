import React, { useState, useRef } from 'react';
import { base44, getClientTenantContext } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import SectionCard from '@/components/SectionCard';
import { AlertTriangle, Phone, Users } from 'lucide-react';
import { recordSafetyEvent } from '@/lib/safetyEvent';
import EditableSafetyText from '@/components/safety/EditableSafetyText';
import CommonRiskEntry from '@/components/risks/CommonRiskEntry';
import { approvedClientScope, sameClientScope } from '@/lib/clientScopedEntities';
import { useRole } from '@/lib/useRole';

// Common risks for each group in an NDIS disability support business.
// "Add" writes the risk straight into the Risk Register so nothing is missed.
export const COMMON_RISK_GROUPS = [
  {
    group: 'Support Workers',
    icon: Users,
    tone: 'bg-brand/10 text-brand',
    risks: [
      { title: 'Manual handling injury during participant transfers', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Moderate', description: 'Strains and back injuries from lifting or transferring participants.\nWhat to do: use mechanical aids, two-person assists where required, keep manual handling training current, and report any near miss.' },
      { title: 'Vehicle accident during participant transport', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Severe', description: 'Collision while driving participants to community access or appointments.\nWhat to do: complete the daily vehicle check, drive to conditions, restrain mobility devices, and call 000 for any injury.' },
      { title: 'Exposure to infectious diseases', category: 'Clinical', likelihood: 'Likely', consequence: 'Minor', description: 'Contact with illness during personal care or shared environments.\nWhat to do: standard precautions, hand hygiene, PPE when indicated, stay home when unwell.' },
      { title: 'Aggression or violence from a participant or visitor', category: 'Participant', likelihood: 'Possible', consequence: 'Major', description: 'Physical or verbal aggression causing injury or psychological harm.\nWhat to do: follow de-escalation training, keep safe distances, remove triggers, call 000 if in danger, and report every incident.' },
      { title: 'Working alone in the community (lone worker risk)', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Moderate', description: 'Injury or unsafe situation with no immediate support nearby.\nWhat to do: share shift location and times, check in with the office, keep phone charged, know the duress procedure.' },
      { title: 'Heat, sun and dehydration during outdoor activities', category: 'Workplace Health & Safety', likelihood: 'Likely', consequence: 'Minor', description: 'Heat exhaustion during community access in warm weather.\nWhat to do: shade, water breaks, hats and sunscreen, reschedule in extreme heat.' },
      { title: 'Medication administration error', category: 'Clinical', likelihood: 'Possible', consequence: 'Major', description: 'Wrong medication, dose, route or time given.\nWhat to do: independent double-check, follow the MAR exactly, call 13HEALTH or Poisons Info 13 11 26 for medication concerns, and report every error.' },
      { title: 'Fatigue from back-to-back or night shifts', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Moderate', description: 'Reduced alertness leading to errors or accidents.\nWhat to do: follow rostered breaks, disclose fatigue to supervisors, and do not drive when severely fatigued.' },
    ],
  },
  {
    group: 'Office Team',
    icon: Users,
    tone: 'bg-teal/10 text-teal',
    risks: [
      { title: 'Repetitive strain from computer work', category: 'Workplace Health & Safety', likelihood: 'Likely', consequence: 'Minor', description: 'Neck, wrist and eye strain from prolonged screen use.\nWhat to do: ergonomic setup, regular breaks, and report discomfort early.' },
      { title: 'Slips, trips and falls in the office', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Minor', description: 'Wet floors, cables, boxes and clutter causing falls.\nWhat to do: keep walkways clear, clean spills immediately, report hazards the same day.' },
      { title: 'Faulty electrical equipment', category: 'Workplace Health & Safety', likelihood: 'Unlikely', consequence: 'Major', description: 'Shock or fire from damaged cords, heaters or appliances.\nWhat to do: tag and test schedule, remove faulty equipment immediately, report to management.' },
      { title: 'Workplace stress and excessive workload', category: 'Workplace Health & Safety', likelihood: 'Likely', consequence: 'Moderate', description: 'Burnout from high demand or conflicting deadlines.\nWhat to do: speak with your supervisor early, use the employee referral procedure, and take planned leave.' },
      { title: 'Confidential data or privacy breach', category: 'Compliance', likelihood: 'Possible', consequence: 'Major', description: 'Loss or wrong disclosure of participant or staff information.\nWhat to do: lock screens, strong passwords, follow the privacy policy, and report suspected breaches immediately.' },
      { title: 'Manual handling when moving stores and supplies', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Minor', description: 'Strains from lifting boxes and stock.\nWhat to do: lift correctly, use trolleys, ask for help with heavy items.' },
      { title: 'Aggressive or distressed visitor at reception', category: 'Workplace Health & Safety', likelihood: 'Possible', consequence: 'Moderate', description: 'Threatening behaviour at the front counter.\nWhat to do: stay calm, keep a barrier, use the duress alert, call 000 if unsafe.' },
    ],
  },
  {
    group: 'Participants',
    icon: Users,
    tone: 'bg-safe/10 text-safe',
    risks: [
      { title: 'Falls at home or in the community', category: 'Participant', likelihood: 'Possible', consequence: 'Major', description: 'Falls causing fractures or head injury.\nWhat to do: keep falls plans current, clear trip hazards, use mobility aids, supervise transfers. Serious falls - call 000.' },
      { title: 'Choking or mealtime difficulty', category: 'Clinical', likelihood: 'Possible', consequence: 'Severe', description: 'Airway obstruction during eating or drinking.\nWhat to do: follow mealtime support plans, texture-modified diets, supervised meals, current first aid. Call 000 for choking.' },
      { title: 'Medication misadventure or missed dose', category: 'Clinical', likelihood: 'Possible', consequence: 'Major', description: 'Harm from wrong, missed or doubled medication.\nWhat to do: call 13HEALTH or Poisons Info 13 11 26, and contact provider admin or management.' },
      { title: 'Wandering or absconding', category: 'Participant', likelihood: 'Possible', consequence: 'Major', description: 'Leaving a supported environment unnoticed.\nWhat to do: follow the absconding plan, maintain supervision levels, alert police and management early.' },
      { title: 'Seizure or sudden medical episode', category: 'Clinical', likelihood: 'Possible', consequence: 'Major', description: 'Seizures or acute illness requiring emergency response.\nWhat to do: follow the seizure/health plan, protect from injury, time the seizure, call 000 for serious or prolonged events.' },
      { title: 'Skin breakdown and pressure injuries', category: 'Clinical', likelihood: 'Possible', consequence: 'Moderate', description: 'Pressure damage for participants with limited mobility.\nWhat to do: repositioning schedules, pressure care equipment, skin checks each shift.' },
      { title: 'Hot water, burns and scalds', category: 'Participant', likelihood: 'Unlikely', consequence: 'Major', description: 'Burns from cooking, hot drinks or water systems.\nWhat to do: test water temperature, supervise cooking, thermostat controls, first aid immediately.' },
      { title: 'Social isolation and mental health decline', category: 'Participant', likelihood: 'Likely', consequence: 'Moderate', description: 'Loneliness affecting wellbeing.\nWhat to do: maintain community access routines, encourage friendships, monitor mood and report changes.' },
    ],
  },
  {
    group: 'Children',
    icon: Users,
    tone: 'bg-warning/10 text-warning',
    risks: [
      { title: 'Choking on food or small objects', category: 'Participant', likelihood: 'Possible', consequence: 'Severe', description: 'Young children explore with their mouths.\nWhat to do: age-appropriate food, keep small objects out of reach, supervise all meals, current first aid. Call 000 for choking.' },
      { title: 'Allergy and anaphylaxis', category: 'Clinical', likelihood: 'Possible', consequence: 'Severe', description: 'Severe allergic reaction to food, stings or medications.\nWhat to do: know the allergy plan, carry the adrenaline auto-injector, call 000 immediately for anaphylaxis.' },
      { title: 'Playground and play-equipment falls', category: 'Participant', likelihood: 'Likely', consequence: 'Minor', description: 'Falls from heights during play.\nWhat to do: supervise, soft-fall surfaces, age-appropriate equipment, first aid for injuries.' },
      { title: 'Driveway and road safety', category: 'Participant', likelihood: 'Possible', consequence: 'Severe', description: 'Children near vehicles at home or during outings.\nWhat to do: hold hands near roads, separate play from driveways, reverse-parking checks, child restraints always.' },
      { title: 'Drowning and water play', category: 'Participant', likelihood: 'Unlikely', consequence: 'Severe', description: 'Pools, baths, dams and buckets are a drowning risk for children.\nWhat to do: constant within-arm\'s-reach supervision, fenced pools, empty buckets, know CPR. Call 000 immediately.' },
      { title: 'Child-safe supervision gaps', category: 'Compliance', likelihood: 'Unlikely', consequence: 'Severe', description: 'A child left unsupervised or with an unscreened adult.\nWhat to do: follow the child-safe policy, verified worker screening, never leave a child alone, hand over to a documented adult only.' },
      { title: 'Sleep and nap safety', category: 'Participant', likelihood: 'Unlikely', consequence: 'Severe', description: 'Unsafe sleep environments increase risk for young children.\nWhat to do: follow safe sleep guidance, correct cot setup, regular checks, no soft bedding.' },
    ],
  },
];

export default function CommonRiskLibrary({ onAdded }) {
  const {user}=useRole();
  const scope=approvedClientScope(getClientTenantContext(),user);
  if(!scope||scope.tenant==='shared')return <p role="alert">Authorised business access is required for the risk library.</p>;
  return <ScopedCommonRiskLibrary key={scope.key} scope={scope} onAdded={onAdded} canAdd={['admin','Provider Administrator','Compliance Manager','Administration','Support Worker','Participant','Employee'].includes(user.role)}/>;
}

function ScopedCommonRiskLibrary({scope,onAdded,canAdd}) {
  const { toast } = useToast();
  const [adding, setAdding] = useState('');

  const lock=useRef(false);
  const [writeHeld,setWriteHeld]=useState(false);
  const add = async (group, risk, actionScope) => {
    if(!canAdd||writeHeld||!['Low','Medium','High','Critical'].includes(risk.rating)||lock.current||actionScope?.key!==scope.key||!sameClientScope(scope,getClientTenantContext()))return;
    lock.current=true;
    const key = `${group}-${risk.title}`;
    setAdding(key);
    try {
      const actor=await base44.auth.me();
      if(approvedClientScope(getClientTenantContext(),actor)?.key!==scope.key||!sameClientScope(scope,getClientTenantContext()))throw new Error('Account scope changed.');
      const today = new Date().toISOString().slice(0, 10);
      const payload={
        tenant_id: scope.tenant,
        report_type: 'Risk',
        title: risk.title,
        description: risk.description,
        category: risk.category,
        likelihood: risk.likelihood,
        consequence: risk.consequence,
        rating: risk.rating,
        status: 'Identified',
        identified_date: today,
      };
      const rec=await base44.entities.Risk.create(payload);
      if(!sameClientScope(scope,getClientTenantContext())||rec?.tenant_id!==scope.tenant||typeof rec?.id!=='string'||!rec.id)throw new Error('Risk creation could not be confirmed.');
      const actual=await base44.entities.Risk.get(rec.id);
      if(!sameClientScope(scope,getClientTenantContext()))return;
      if(actual.id!==rec.id||Object.entries(payload).some(([k,v])=>actual[k]!==v))throw new Error('Risk readback differs.');
      let receiptObserved=false;
      try { await recordSafetyEvent('Risk', rec.id, { notify: false }); receiptObserved=true; } catch { /* linked receipt separately unconfirmed */ }
      if(!sameClientScope(scope,getClientTenantContext()))return;
      toast({ title: 'Identified risk saved and matched in readback', description: receiptObserved?'Safety-event response received; actual delivery is not verified.':'Safety-event receipt not confirmed; review the register before retrying.' });
      if (onAdded) await onAdded();
    } catch (error) {
      if(sameClientScope(scope,getClientTenantContext())){setWriteHeld(true);toast({ title: 'Risk creation not confirmed', description: 'Further additions held in this view. Reconcile the risk register before reopening.', variant: 'destructive' });}
    } finally {
      lock.current=false;
      if(sameClientScope(scope,getClientTenantContext()))setAdding('');
    }
  };

  if(!sameClientScope(scope,getClientTenantContext()))return <p role="alert">Account scope changed. Reopen the risk library.</p>;
  return (
    <div className="space-y-4">
      {/* What to do guidance */}
      <div className="rounded-2xl border border-red-300 bg-red-50 p-5 dark:border-red-500/30 dark:bg-red-500/10">
        <p className="flex items-center gap-2 text-sm font-bold text-red-700 dark:text-red-300"><AlertTriangle className="h-4 w-4" />Risk management - what to do</p>
        <ul className="mt-2 space-y-1 text-sm text-red-700/90 dark:text-red-300/90">
          {['Serious or emergency risk: call 000 immediately, then contact provider admin or management.', 'Every shift, do a quick hazard scan of the environment and the people you support - if a hazard or risk is missing from the register, report it the same day with the Report Hazard button above.', 'Common risks for each group are listed below - add any that apply to your work so they are assessed, controlled and reviewed.', 'Controlled risks are reviewed on their review date; anything High or Critical is escalated to management straight away.'].map((text, index) => <li key={index}><EditableSafetyText module="risks" guidanceKey={`procedure-${index}`} defaultText={text} /></li>)}
          <li><a href="tel:000" className="inline-flex items-center gap-1 font-bold underline"><Phone className="h-3 w-3" />Call 000</a></li>
        </ul>
      </div>

      {writeHeld&&<p role="alert" className="text-sm text-destructive">A risk write could not be confirmed. Further additions are held in this view; reconcile the register before reopening.</p>}
      <SectionCard collapsible title="Common Risks &amp; Hazards Library" description="Built-in risk references. Select a provisional initial rating before adding an identified risk. Text and likelihood/consequence are template suggestions, not completed assessments; shared overrides are not copied. Review each risk locally.">
        <div className="grid gap-4 md:grid-cols-2">
          {COMMON_RISK_GROUPS.map((group) => (
            <details key={group.group} className={`self-start rounded-xl border border-border/60 p-4 ${group.tone}`}>
              <summary className="mb-2 cursor-pointer text-sm font-semibold">{group.group}</summary>
              <div className="space-y-2">
                {group.risks.map((risk) => <CommonRiskEntry key={risk.title} group={group.group} risk={risk} adding={adding} onAdd={add} canAdd={canAdd&&!writeHeld} />)}
              </div>
            </details>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}