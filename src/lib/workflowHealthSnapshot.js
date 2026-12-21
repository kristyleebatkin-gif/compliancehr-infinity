// Point-in-time status from Base44's workflow register, not a live monitor.
// Only administrators see this operational inventory.
export const workflowHealthSnapshot = {
  "observedOn": "2026-12-21",
  "rows": [
    {
      "id": "6af9617265b385c312c8cf0b",
      "name": "Autonomous Agent Pass",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-12-03T20:02:07.002000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Runs every active autonomous agent over the assurance registers each morning and files its advisory recommendations for human review."
    },
    {
      "id": "6af344b2de1fc897a6e7b762",
      "name": "14 Day Compliance Deadline Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T21:03:48.617000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan of NDIS compliance deadlines, staff certifications and assigned compliance tasks. Creates one reminder per recipient and due date within 14 days, plus an in-app notification. An email workflow sends the reminder."
    },
    {
      "id": "6af344b2de1fc897a6e7b760",
      "name": "Compliance Deadline Reminder Email",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-05T21:01:53.429000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Emails an app user when a 14-day compliance reminder is created for them."
    },
    {
      "id": "6ad845a0e4872fe9ce20cace",
      "name": "Task Lifecycle Alerts",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-10-28T20:53:47.631000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "Notify assigned app users when tasks are assigned, rescheduled, returned or closed, and notify existing approvers when sign-off is requested."
    },
    {
      "id": "6ad840f2beb4618e165194aa",
      "name": "Profile Identity Expiry Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T23:04:00.906000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Check saved employee licence, rego and Medicare expiry dates daily; notify their registered owner within 30, 14 and 7 days, on expiry, and once after expiry without daily duplicates."
    },
    {
      "id": "6ad7c9659ccd12e2485d436c",
      "name": "30 Completed Task Reports",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-28T20:56:21.926000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Record each task once when it is completed, before manager sign-off, and privately save a PDF and CSV after every 30 completions."
    },
    {
      "id": "6ad7c3535b38011d04fcc41c",
      "name": "30 Action Reports",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-11-05T16:47:11.708000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "Generate and privately save a PDF and CSV report for every batch of 30 logged app actions, available from the Document Vault activity log."
    },
    {
      "id": "6ad6eedaa701685299ad9794",
      "name": "Procurement Automation Sweep",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-10-28T09:06:23.351000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Runs the end-to-end procurement automation hourly: matches supplier receipts to orders, advances matched orders, reconciles bank payments and alerts management"
    },
    {
      "id": "6ad6e607f84ebf318982a988",
      "name": "Meeting Reminder Alerts",
      "status": "inactive",
      "reason": "workflows_not_available",
      "lastRun": "2026-12-15T16:13:34.900000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Sends 24-hour and 12-hour reminder emails to meeting attendees, with dedupe so nobody gets a reminder twice"
    },
    {
      "id": "6ad6d42562cb79e403639a5d",
      "name": "Procurement Order Alerts",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Notifies management and finance staff whenever a purchase order is created or its status changes"
    },
    {
      "id": "6ad6ce36b6be77fd16997d3b",
      "name": "Import Payroll From Intake",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "When an employee intake case is created or approved, pulls banking, super and TFN details into the HR payroll register"
    },
    {
      "id": "6ad6c8743d526ec49f727056",
      "name": "Review Aging Alerts",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:31:41.805000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily aging scan across risks, incidents, feedback, complaints, issues, take fives and safety checks. Colours items yellow at 2 months and red at 10 weeks, alerts managers the day before 3 months, and records the time, date and cycle on each record and in the audit log."
    },
    {
      "id": "6ad6aaecb80de57a87c77b00",
      "name": "Leave Request Alerts",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "When a leave request is entered in the HR Hub, logs it to the audit log and notifies admin staff by email."
    },
    {
      "id": "6ad6a4b12a50fd16a3715d64",
      "name": "Module Daily Status Snapshot",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:33:54.129000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily at 8:30 AM (Australia/Brisbane): records a live-status snapshot of every module's register counts for the exportable dashboard log"
    },
    {
      "id": "6ad68bf4d54c8bb9d63783dd",
      "name": "Event Attendee Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-13T23:01:52.882000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Every Monday at 9am: emails all attendees and contacts of programs and events starting within the next 7 days."
    },
    {
      "id": "6ad68bf4d54c8bb9d63783db",
      "name": "Car Safety Check Alerts",
      "status": "inactive",
      "reason": "workflows_not_available",
      "lastRun": "2026-12-15T16:25:27.515000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Every 5 minutes: sends the assigned support worker a car safety check prompt 5 minutes before their scheduled shift, once per shift."
    },
    {
      "id": "6ad68bf4d54c8bb9d63783d9",
      "name": "Shift Note Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-15T09:02:42.538000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily at 7pm Australia/Brisbane: employee reminders on days 1-5 after shift end; manager escalation from day 6. Delivery and matching require validation."
    },
    {
      "id": "6ad607f34323d1afd420f7b1",
      "name": "Weekly Compliance Audit Report",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-13T22:01:51.242000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Every Monday morning, snapshots the live compliance health score and all monitored controls into an automated weekly PDF-ready audit report saved to the Compliance Hub."
    },
    {
      "id": "6ad607204c015e0f7f52ebd4",
      "name": "Staff Risk Alert Certificate Change",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "The moment a staff certificate is created or changed, scores every staff member's compliance risk and instantly notifies admins in-app for anyone whose risk score exceeds the threshold."
    },
    {
      "id": "6ad607204c015e0f7f52ebd2",
      "name": "Staff Risk Alert Document Change",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-21T17:18:20.612000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "The moment an employee document is created or changed, scores every staff member's compliance risk and instantly notifies admins in-app for anyone whose risk score exceeds the threshold."
    },
    {
      "id": "6ad6071f4c015e0f7f52ebd0",
      "name": "Staff Risk Alert Task Change",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-10-28T11:12:39.198000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "The moment a compliance task is created or changed, scores every staff member's compliance risk and instantly notifies admins in-app for anyone whose risk score exceeds the threshold."
    },
    {
      "id": "6ad602c3718cf00bb0c4ebe8",
      "name": "Staff Doc Two-Week Alerts",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:46:45.559000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan of staff compliance documents expiring within two weeks. Creates an in-app notification for each affected staff member so they see the renewal deadline in their notification bell (once per document and expiry date)."
    },
    {
      "id": "6ad5fff039d75cb5bbf4921d",
      "name": "Compliance Push Alerts",
      "status": "inactive",
      "reason": "workflows_not_available",
      "lastRun": "2026-12-15T16:03:35.088000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Hourly scan that sends mobile push notifications to staff for new compliance task assignments and staff document/certificate renewals due in the next 7 days (each notified once)."
    },
    {
      "id": "6ad5fb5880e5256826c08c71",
      "name": "Staff Compliance Flag Scan",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T23:03:45.037000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan that flags staff members whose compliance progress (onboarding pack completion) is below 80%. Notifies admins in-app and emails them when a staff member newly drops below the threshold."
    },
    {
      "id": "6ad5f8eddca791917c5b5b6e",
      "name": "Document Audit: Employee",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-28T04:06:30.924000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "Automatically records who changed, created or deleted an employee profile document and when, into the central audit log and the employee's profile audit trail."
    },
    {
      "id": "6ad5f8eddca791917c5b5b6c",
      "name": "Document Audit: Participant",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-21T13:58:17.127000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "Automatically records who changed, created or deleted a participant profile document and when, into the central audit log and the participant's profile audit trail."
    },
    {
      "id": "6ad5f78811d19356062c7a01",
      "name": "Certification & Intake Expiry Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:18:46.260000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan of staff compliance certifications (Certificate register) and intake onboarding/offboarding tasks that are expired, overdue or expiring within their reminder window. Emails each affected staff member one consolidated branded reminder and records the alert so each item state only reminds once."
    },
    {
      "id": "6ad5b2b0464763b385a5a988",
      "name": "Overdue Task Sweep",
      "status": "inactive",
      "reason": "workflows_not_available",
      "lastRun": "2026-12-15T16:01:38.924000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Every hour: catches compliance tasks that quietly crossed their due date and alerts the assignee, everyone responsible and all admins once per task."
    },
    {
      "id": "6ad5b2b0464763b385a5a986",
      "name": "Overdue Task Instant Alert",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-15T14:02:26.796000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "The moment a compliance task is created or changed while already past its due date, instantly alerts the assignee, everyone responsible and all admins."
    },
    {
      "id": "6ad5b009fb1cd3ef0ab0337e",
      "name": "Compliance Calendar Sync",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-11-01T19:49:32.371000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Syncs all active compliance task deadlines into Google Calendar as all-day events so nothing expires unnoticed"
    },
    {
      "id": "6ad5a1beff45430af7eedc93",
      "name": "Auto Route: Internal Audits",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-19T04:54:27.410000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files internal audits into the audit register and auto-creates compliance issues from findings"
    },
    {
      "id": "6ad5a0b04f4186b5ee9d5c8f",
      "name": "KPI Auto Calculate",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T20:19:24.429000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Recomputes derivable provider KPIs from live records every morning and refreshes their status."
    },
    {
      "id": "6ad5977c13055a8c079bd7d4",
      "name": "Compliance Issues Weekly Digest",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-13T22:31:31.176000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Every Monday at 8:30am, emails management a resolution status report on the Compliance Issues register"
    },
    {
      "id": "6ad5977c13055a8c079bd7d2",
      "name": "Compliance Issue Overdue Reminders",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-11-01T20:34:54.162000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Every morning, escalates compliance issues past their target date: creates follow-up tasks, notifies management and logs the escalation"
    },
    {
      "id": "6ad591d02a8c0d38e0fb5e7b",
      "name": "Register Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:20:56.673000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan across every register for items without automated follow-up: quality escalations, overdue invoices, quote expiry, certificate expiry, document reviews, asset maintenance, equipment/MSDS reviews, upcoming events, meeting actions, lead follow-ups, NDIS deadlines, supplier review and compliance checklist tasks. Posts Communication Centre alerts and admin notifications once per item state."
    },
    {
      "id": "6ad58aacf0c119cfbbdba2c9",
      "name": "Suggestions Digest Email",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-13T22:02:38.070000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Every Monday at 8:00am, compiles AI suggestions across every register and emails the full list to the manager"
    },
    {
      "id": "6ad57510673b2cb3b8892e2f",
      "name": "Key Authority Expiry Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:39:54.342000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan of delegated authorities on key personnel that have expired or expire within 30 days. Posts an alert into the Communication Centre diary and notifies administrators once per state change."
    },
    {
      "id": "6ad56c9e5730d1f73ba33452",
      "name": "Audit Action Escalation",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-11-01T20:33:54.227000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Daily at 7:30am: escalates overdue audit corrective actions — emails the owner, logs the escalation in the Communication Centre and raises an overdue notification."
    },
    {
      "id": "6ad437cad0a9a6b2ae26479c",
      "name": "Offboarding Task Pack",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "When a staff profile is set to Inactive, generates the offboarding task pack (exit, property, access, final pay, handover)"
    },
    {
      "id": "6ad437cad0a9a6b2ae26479a",
      "name": "Onboarding Task Pack",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-20T12:32:22.409000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "When a staff profile is created, generates the full onboarding task pack (contract, checks, training, induction, IT, rostering)"
    },
    {
      "id": "6ad437b0d0a9a6b2ae264780",
      "name": "Contract & Volunteer Expiry Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-13T21:01:37.716000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Mondays at 7am: emails the manager a digest of employment contracts ending and volunteer checks/documents/training expiring within 30 days, and logs it in the Communication Centre."
    },
    {
      "id": "6ad43796d0a9a6b2ae264760",
      "name": "Auto Next Review",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "When a performance review is completed, sets the next review date by cadence and creates a follow-up review reminder task"
    },
    {
      "id": "6ad43788d0a9a6b2ae264747",
      "name": "Appraisal Reminders",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-11-01T20:02:02.501000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Daily at 7am: emails the reviewer of every scheduled performance review that falls due within 7 days, and logs each reminder in the Communication Centre."
    },
    {
      "id": "6ad43764d0a9a6b2ae26471a",
      "name": "Todo Sign-off Requests",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-20T13:03:57.249000Z",
      "lastStatus": "failed",
      "kind": "entity",
      "description": "When a task moves to Pending Approval, emails the manager a sign-off request and logs it in the Communication Centre"
    },
    {
      "id": "6ad42b1a94ce2a2fd36808df",
      "name": "Compliance Task Expiry Alerts",
      "status": "inactive",
      "reason": "consecutive_failures",
      "lastRun": "2026-11-01T20:04:36.134000Z",
      "lastStatus": "failed",
      "kind": "scheduled",
      "description": "Daily at 7am (Brisbane): alerts staff immediately when their compliance tasks or worker screenings are due or overdue, by email plus in-app notification."
    },
    {
      "id": "6ad40d8916750879e4fd7a4c",
      "name": "Daily Brief",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:33:53.236000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily at 8:30 AM (Australia/Brisbane): morning summary brief of expiries, overdue tasks, incidents, risks and unfilled shifts emailed and notified to administrators"
    },
    {
      "id": "6ad3eec140e3834cf1ba1ba5",
      "name": "Staff Document Expiry Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:31:50.978000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily scan of staff compliance documents (police checks, cards, certificates, licences) that have expired or expire within 30 days. Posts an alert into the Communication Centre diary, notifies administrators and emails the affected staff member once per document state."
    },
    {
      "id": "6acc91a9099a20bd7514c768",
      "name": "Auto Route: Take Fives",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Files every new Take Five assessment into the Take Five Register automatically"
    },
    {
      "id": "6acc91a8099a20bd7514c766",
      "name": "Auto Route: Meetings",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-18T02:33:29.804000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new meeting into the Meeting Minutes Register automatically"
    },
    {
      "id": "6acc91a8099a20bd7514c764",
      "name": "Auto Route: Emergency Drills",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Files every new emergency drill into the Emergency Drill Register automatically"
    },
    {
      "id": "6acc91a8099a20bd7514c762",
      "name": "Auto Route: Training",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Files every new training completion into the Training Register automatically"
    },
    {
      "id": "6acc91a8099a20bd7514c760",
      "name": "Auto Route: Investigations",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Files every new investigation into the Investigation Register automatically"
    },
    {
      "id": "6acc91a8099a20bd7514c75e",
      "name": "Auto Route: Data Breaches",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-18T03:11:15.473000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new data breach into the Data Breach Register and escalates it to management"
    },
    {
      "id": "6acc91a8099a20bd7514c75c",
      "name": "Auto Route: Goal Progress",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-22T00:51:34.306000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new goal progress note into the Goal Progress Register automatically"
    },
    {
      "id": "6acc91a8099a20bd7514c75a",
      "name": "Auto Route: Risk Reports",
      "status": "active",
      "reason": null,
      "lastRun": "2026-11-10T14:37:53.686000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new risk report into the matching Risk, Hazard or Near Miss Register, escalating High and Critical ratings"
    },
    {
      "id": "6acc91a8099a20bd7514c758",
      "name": "Auto Route: Feedback",
      "status": "active",
      "reason": null,
      "lastRun": "2026-11-26T22:01:38.821000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new feedback or survey response into the Feedback Register automatically"
    },
    {
      "id": "6acc91a7099a20bd7514c756",
      "name": "Auto Route: Incidents",
      "status": "active",
      "reason": null,
      "lastRun": "2026-10-28T13:48:04.117000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new or updated incident into the Incident Register and escalates new incidents to management"
    },
    {
      "id": "6acc91a7099a20bd7514c754",
      "name": "Auto Route: Shift Notes",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Files every new shift note into the Communication Register and its linked profile automatically"
    },
    {
      "id": "6acc91a7099a20bd7514c752",
      "name": "Auto Route: Communications",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-01T22:21:09.036000Z",
      "lastStatus": "success",
      "kind": "entity",
      "description": "Files every new communication or message into the Communication Register automatically"
    },
    {
      "id": "6acc7bc90f2eaed452c2a67b",
      "name": "NDIS News Updates",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T21:01:46.492000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Fetches the latest NDIS news, pricing and compliance updates daily at 7am and saves them to the NDIS Updates library."
    },
    {
      "id": "6acc2e9df148cf4d9c028200",
      "name": "Task Due Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T21:02:04.162000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily at 7am: emails a reminder to every person responsible for a pending shared to-do that is due today or overdue."
    },
    {
      "id": "6acc0fbb5c1887fd491e4efc",
      "name": "Follow-up Automations",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:03:31.110000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily at 8am: staff surveys (6 weeks after start, then 3-monthly, recorded in the feedback register), admin progress note/report copies every 10 weeks (due 3-monthly), and individual (3-monthly) / home (monthly) risk assessment due tracking with action logging."
    },
    {
      "id": "6acc0c697000894badda3859",
      "name": "Details Check Reminders",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "scheduled",
      "description": "Every 3 months (1st Jan, Apr, Jul, Oct, 9am): prompts staff and participants to check their personal details via email and logs the request on their profile."
    },
    {
      "id": "6acc026f20a3cc6e3c9795ec",
      "name": "Compliance Kit Reminders",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T22:03:10.059000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily reminder to administrators when natural disaster kits, first aid kits, fire drills and completed compliance checklists fall due within 30 days (6-monthly cycle)."
    },
    {
      "id": "6acad60efbd3a7b73b68e033",
      "name": "Monthly Training Audit Report",
      "status": "active",
      "reason": null,
      "lastRun": "2026-11-30T23:02:25.313000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Emails the staff training audit report PDF to the admin inbox at 9am on the 1st of every month"
    },
    {
      "id": "6acad08619b55cf7c43eea80",
      "name": "High Severity Incident Alert",
      "status": "active",
      "reason": null,
      "lastRun": null,
      "lastStatus": null,
      "kind": "entity",
      "description": "Retired fixed-recipient email. Incident alerts are handled by the organisation-scoped Auto Route: Incidents workflow."
    },
    {
      "id": "6acacca73f13662c49b1cadf",
      "name": "Shift Reminder Alerts",
      "status": "inactive",
      "reason": "workflows_not_available",
      "lastRun": "2026-12-15T16:04:53.183000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Hourly: emails staff members 24 hours before their scheduled shift starts (each shift is reminded once)."
    },
    {
      "id": "6acac7c7168278f522e80d5c",
      "name": "Training Expiry Alerts",
      "status": "active",
      "reason": null,
      "lastRun": "2026-12-14T23:01:30.802000Z",
      "lastStatus": "success",
      "kind": "scheduled",
      "description": "Daily at 9am: emails staff and their supervisor whose training certifications expire in exactly 30 days."
    }
  ]
};
