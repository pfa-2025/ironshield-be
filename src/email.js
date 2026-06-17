import nodemailer from 'nodemailer'
import { config } from './config.js'

let transporter

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    })
  }

  return transporter
}

function buildEmailMarkup({ registration, event, eventUrl }) {
  const meetingLine =
    event.meetingProvider === 'onsite'
      ? `<p style="margin:0 0 10px;">Location: <strong>${event.location}</strong></p>`
      : `<p style="margin:0 0 10px;">Join link: <a href="${event.meetingUrl}" style="color:#b88f1d;">${event.meetingUrl}</a></p>`

  const accessLabel =
    event.meetingProvider === 'google_meet'
      ? 'Google Meet'
      : event.meetingProvider === 'zoom'
        ? 'Zoom'
        : event.meetingProvider === 'onsite'
          ? 'In-Person'
          : 'Event Access'

  return {
    subject: `You're registered for ${event.title}`,
    text: [
      `Hello ${registration.fullName},`,
      '',
      `You are registered for ${event.title}.`,
      `Date: ${event.date}`,
      `Time: ${event.time}`,
      `Location: ${event.location}`,
      event.meetingProvider === 'onsite'
        ? `Event format: In-Person`
        : `${accessLabel} link: ${event.meetingUrl}`,
      `Event details: ${eventUrl}`,
      '',
      'Thank you,',
      'IronShield Financial',
    ].join('\n'),
    html: `
      <div style="font-family:Poppins,Arial,sans-serif;background:#f7f1e7;padding:24px;color:#243c62;">
        <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #eadfcb;border-radius:12px;overflow:hidden;">
          <div style="background:#12284a;padding:28px 32px;color:#ffffff;">
            <p style="margin:0;font-size:12px;letter-spacing:0.2em;text-transform:uppercase;color:#d4af37;">IronShield Financial</p>
            <h1 style="margin:12px 0 0;font-size:28px;line-height:1.2;">Event Registration Confirmed</h1>
          </div>
          <div style="padding:32px;">
            <p style="margin:0 0 18px;font-size:16px;line-height:1.7;">Hello ${registration.fullName},</p>
            <p style="margin:0 0 18px;font-size:16px;line-height:1.7;">Your registration is confirmed for <strong>${event.title}</strong>.</p>
            <div style="background:#f7f1e7;border:1px solid #eadfcb;border-radius:10px;padding:20px 22px;margin:22px 0;">
              <p style="margin:0 0 10px;">Date: <strong>${event.date}</strong></p>
              <p style="margin:0 0 10px;">Time: <strong>${event.time}</strong></p>
              <p style="margin:0 0 10px;">Event type: <strong>${event.type}</strong></p>
              ${meetingLine}
            </div>
            <p style="margin:0 0 18px;font-size:15px;line-height:1.7;">You can revisit the event details here: <a href="${eventUrl}" style="color:#b88f1d;">${eventUrl}</a></p>
            <p style="margin:0;font-size:15px;line-height:1.7;">Thank you,<br />IronShield Financial</p>
          </div>
        </div>
      </div>
    `,
  }
}

export async function sendRegistrationConfirmation({
  registration,
  event,
  eventUrl,
}) {
  const transport = getTransporter()
  const message = buildEmailMarkup({ registration, event, eventUrl })

  const mailOptions = {
    from: config.smtp.from,
    to: registration.email,
    subject: message.subject,
    text: message.text,
    html: message.html,
  }

  if (config.smtp.replyTo) {
    mailOptions.replyTo = config.smtp.replyTo
  }

  const info = await transport.sendMail(mailOptions)

  return {
    subject: message.subject,
    messageId: info.messageId,
  }
}
