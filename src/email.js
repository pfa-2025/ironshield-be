import nodemailer from 'nodemailer'
import { config } from './config.js'

let transporter

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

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

function buildAppointmentNotificationMarkup({ appointment }) {
  const submittedAt = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/New_York',
  }).format(new Date(appointment.createdAt))

  const phoneLine = appointment.phone || 'Not provided'
  const noteLine = appointment.message || 'No message provided'
  const safeName = escapeHtml(appointment.fullName)
  const safeEmail = escapeHtml(appointment.email)
  const safePhone = escapeHtml(phoneLine)
  const safeDate = escapeHtml(appointment.preferredDate)
  const safeTime = escapeHtml(appointment.preferredTime)
  const safeSubmittedAt = escapeHtml(submittedAt)
  const safeNote = escapeHtml(noteLine)

  return {
    subject: `New meeting request from ${appointment.fullName}`,
    text: [
      'A new meeting request has been submitted.',
      '',
      `Name: ${appointment.fullName}`,
      `Email: ${appointment.email}`,
      `Phone: ${phoneLine}`,
      `Preferred date: ${appointment.preferredDate}`,
      `Preferred time: ${appointment.preferredTime}`,
      `Submitted: ${submittedAt}`,
      '',
      'Message:',
      noteLine,
    ].join('\n'),
    html: `
      <div style="font-family:Poppins,Arial,sans-serif;background:#f7f1e7;padding:24px;color:#243c62;">
        <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #eadfcb;border-radius:12px;overflow:hidden;">
          <div style="background:#12284a;padding:28px 32px;color:#ffffff;">
            <p style="margin:0;font-size:12px;letter-spacing:0.2em;text-transform:uppercase;color:#d4af37;">IronShield Financial</p>
            <h1 style="margin:12px 0 0;font-size:28px;line-height:1.2;">New Meeting Request</h1>
          </div>
          <div style="padding:32px;">
            <p style="margin:0 0 18px;font-size:16px;line-height:1.7;">A new meeting request was submitted through the website.</p>
            <div style="background:#f7f1e7;border:1px solid #eadfcb;border-radius:10px;padding:20px 22px;margin:22px 0;">
              <p style="margin:0 0 10px;">Name: <strong>${safeName}</strong></p>
              <p style="margin:0 0 10px;">Email: <a href="mailto:${safeEmail}" style="color:#b88f1d;">${safeEmail}</a></p>
              <p style="margin:0 0 10px;">Phone: <strong>${safePhone}</strong></p>
              <p style="margin:0 0 10px;">Preferred date: <strong>${safeDate}</strong></p>
              <p style="margin:0 0 10px;">Preferred time: <strong>${safeTime}</strong></p>
              <p style="margin:0;">Submitted: <strong>${safeSubmittedAt}</strong></p>
            </div>
            <p style="margin:0 0 10px;font-size:15px;line-height:1.7;"><strong>Message</strong></p>
            <p style="margin:0;font-size:15px;line-height:1.7;white-space:pre-line;">${safeNote}</p>
          </div>
        </div>
      </div>
    `,
  }
}

export async function sendAppointmentRequestNotification({
  appointment,
  recipientEmails,
}) {
  const transport = getTransporter()
  const message = buildAppointmentNotificationMarkup({ appointment })

  const mailOptions = {
    from: config.smtp.from,
    to: recipientEmails.join(', '),
    subject: message.subject,
    text: message.text,
    html: message.html,
    replyTo: appointment.email,
  }

  const info = await transport.sendMail(mailOptions)

  return {
    subject: message.subject,
    messageId: info.messageId,
  }
}
