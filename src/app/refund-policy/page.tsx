export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-[#070707] text-white py-12 px-4">
      <div className="max-w-4xl mx-auto space-y-8 text-sm text-white/80 leading-relaxed">
        <div className="border-b border-white/10 pb-6 space-y-2">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Refund Policy
          </h1>
          <p className="text-xs font-mono text-[#9ee04a]">Last Updated: 23 November, 2026</p>
        </div>

        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-white">Introduction</h2>
          <p>
            This Refund Policy (the &ldquo;Policy&rdquo;) informs you (the &ldquo;Event
            Attendee&rdquo;) about your right to receive a refund for tickets purchased on the{" "}
            <strong className="text-white">Slotty.Africa (&ldquo;Slotty&rdquo;)</strong> platform
            via our website or mobile application (the &ldquo;Platform&rdquo;).
          </p>
          <p>
            By accepting this Policy, you agree that you have read this Policy carefully to
            understand your rights as set out below.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-white">You Agree As Follows:</h2>
          <ul className="list-disc pl-6 space-y-3">
            <li>
              That Slotty is a self-service Platform that lets event creators (&ldquo;Event
              Organisers&rdquo;) sell tickets directly to their intended audience;
            </li>
            <li>
              That Slotty only uses the Platform to allow Event Organisers sell tickets to Event
              Attendees and is not directly involved in the organisation or quality of these
              events. Event Organisers are responsible for their own terms of sale and for any
              enquiries that you may have. We are, therefore, not responsible for any loss or
              damage which occurs as a result of the cancellation of an event or mishap experienced
              at any event paid for via our Platform;
            </li>
            <li>
              That Slotty reserves the right to charge a one-time non-refundable processing fee
              (&ldquo;Slotty Fee&rdquo;) for every ticket purchased via the Platform;
            </li>
            <li>
              In the event that you are dissatisfied with the cancellation or quality of an event,
              Slotty will not be liable for any damages, whether direct, indirect, incidental,
              consequential, special, punitive or exemplary, arising out of or in any way connected
              with your experience at an event paid for via our Platform;
            </li>
            <li>
              In the event that you are dissatisfied with the cancellation or quality of an event
              and you request a refund from the Event Organisers, you are only entitled to a full
              refund of the ticket from the Event Organisers. Slotty Fee shall not form part of the
              refund granted to you;
            </li>
            <li className="font-bold text-white">
              SLOTTY WILL NOT REFUND THE COST OF TICKETS PURCHASED VIA THE PLATFORM IN THE EVENT
              THAT YOU ARE DISSATISFIED WITH THE QUALITY OF AN EVENT.
            </li>
            <li>
              If after payment has been made through our Platform, the event gets cancelled or you
              are unable to attend an event for any reason, including but not limited to: severe or
              extraordinary weather (including flood, earthquake, or other act of god); fire, war,
              pandemic, epidemic, insurrection, terrorist act, riot, accident, emergency or action
              of government, Slotty will only assist with facilitating a refund from the Event
              Organisers and shall not be held liable for such refund.
            </li>
          </ul>
        </section>

        <section className="space-y-3 border-t border-white/10 pt-6">
          <p>
            If you experience any of the circumstances mentioned above, you agree to reach out
            directly to the Event Organiser to discuss your ticket refund.
          </p>
          <p>
            If you require any further information on how refund requests are handled, please
            contact Slotty Support at{" "}
            <span className="text-[#9ee04a]">support@slotty.africa</span>.
          </p>
        </section>
      </div>
    </div>
  );
}