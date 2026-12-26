const { createClient } = require('@supabase/supabase-js');
const transporter = require('../config/mailer');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

const getMyAppointments = async (req, res) => {
  try {
    const email = req.user.email;
    // Using service role key to bypass any RLS select restrictions
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    
    // Fetch user's appointments
    const { data, error } = await supabase
      .from('appointments')
      .select(`
        *,
        hospitals (id, name, address, phone, latitude, longitude),
        visit_feedback (wait_minutes, outcome, rating, comments, created_at)
      `)
      .eq('patient_email', email)
      .order('appointment_date', { ascending: false });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.status(200).json(data);
  } catch (err) {
    console.error('Fetch Appointments Error:', err);
    return res.status(500).json({ error: 'Failed to fetch appointments.' });
  }
};

const bookAppointment = async (req, res) => {
  try {
    const email = req.user.email;
    const name = req.user.user_metadata?.full_name || email;
    const { hospital_id, doctor_id, appointment_date, notes, hospital, triage_log_id } = req.body;
    
    const when = new Date(appointment_date);
    if (!appointment_date || isNaN(when.getTime())) {
      return res.status(400).json({ error: 'Please choose a valid date and time.' });
    }
    if (when.getTime() < Date.now() - 5 * 60 * 1000) {
      return res.status(400).json({ error: 'Please choose a time in the future.' });
    }

    // Using service role key to completely bypass the database RLS INSERT restrictions!
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Resolve the hospital. Hospitals from the Pune database arrive with their
    // real id — use it directly (names are not unique: chains have branches).
    let resolvedHospitalId = null;

    if (Number.isInteger(Number(hospital_id)) && Number(hospital_id) > 0) {
      const { data: byId } = await supabase.from('hospitals').select('id').eq('id', Number(hospital_id)).limit(1);
      if (byId && byId.length > 0) resolvedHospitalId = byId[0].id;
    }

    if (!resolvedHospitalId && hospital && hospital.name) {
      // Find if hospital already exists in DB by name
      const { data: existingHosp, error: findError } = await supabase
        .from('hospitals')
        .select('id')
        .eq('name', hospital.name)
        .limit(1);

      if (findError) {
        console.error('Find hospital error:', findError);
      }

      if (existingHosp && existingHosp.length > 0) {
        resolvedHospitalId = existingHosp[0].id;
      } else {
        // Insert new hospital into DB
        const { data: newHosp, error: insertHospError } = await supabase
          .from('hospitals')
          .insert([{
            name: hospital.name,
            location: hospital.location || 'Unknown Location',
            distance: hospital.distance || '0.0 miles',
            rating: hospital.rating || 4.5,
            image_url: hospital.image_url || hospital.image || 'https://images.unsplash.com/photo-1587351021759-3e566b6af7cc?auto=format&fit=crop&q=80&w=600&h=400',
            wait_time: hospital.wait_time || '15 mins'
          }])
          .select();

        if (insertHospError) {
          console.error('Failed to insert new hospital:', insertHospError);
        } else if (newHosp && newHosp.length > 0) {
          resolvedHospitalId = newHosp[0].id;
        }
      }
    }

    const validHospitalId = resolvedHospitalId || hospital_id || 1;

    // Check if the appointment slot is already booked for this hospital
    const { data: existingAppts, error: checkError } = await supabase
      .from('appointments')
      .select('id')
      .eq('hospital_id', validHospitalId)
      .eq('appointment_date', appointment_date);

    if (checkError) {
      return res.status(500).json({ error: 'Failed to verify appointment availability.' });
    }

    if (existingAppts && existingAppts.length > 0) {
      return res.status(409).json({ error: 'This time slot is already booked for this hospital. Please choose a different date or time.' });
    }

    const { data, error } = await supabase
      .from('appointments')
      .insert([{
        patient_email: email,
        patient_name: name,
        hospital_id: validHospitalId,
        doctor_id: doctor_id || 1, // Default if not provided
        appointment_date,
        notes,
        status: 'Upcoming',
        // Link to the symptom check that led to this booking (anonymous log id).
        triage_log_id: Number.isInteger(Number(triage_log_id)) && Number(triage_log_id) > 0 ? Number(triage_log_id) : null
      }])
      .select(`
        *,
        hospitals (name, location, distance)
      `);

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    // Send confirmation email
    try {
      const hospitalName = data[0].hospitals?.name || 'ArogyaConnect Partner Hospital';
      const formattedDate = new Date(appointment_date).toLocaleString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
      
      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: 'Your visit request - ArogyaConnect',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
            <h2 style="color: #2563eb;">Visit request saved</h2>
            <p>Dear <strong>${name}</strong>,</p>
            <p>Your visit request has been saved in ArogyaConnect. <strong>The hospital is not contacted automatically</strong> — please call them to confirm the time.</p>
            <div style="background-color: #f8fafc; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <p style="margin: 5px 0;"><strong>Hospital:</strong> ${hospitalName}</p>
              <p style="margin: 5px 0;"><strong>Location/Address:</strong> ${data[0].hospitals?.location || 'Local Area'}</p>
              <p style="margin: 5px 0;"><strong>Distance:</strong> ${data[0].hospitals?.distance || 'N/A'}</p>
              <p style="margin: 5px 0;"><strong>Date & Time:</strong> ${formattedDate}</p>
              <p style="margin: 5px 0;"><strong>Reason:</strong> ${notes || 'Routine Checkup'}</p>
            </div>
            <p>In an emergency, do not wait for an appointment: call 108 or 112.</p>
            <p>Best regards,<br><strong>ArogyaConnect Team</strong></p>
          </div>
        `
      };

      await transporter.sendMail(mailOptions);
      console.log('Confirmation email sent to:', email);
    } catch (emailError) {
      console.error('Failed to send confirmation email:', emailError);
      // We don't fail the booking if the email fails to send
    }

    return res.status(201).json({ message: 'Appointment booked successfully', appointment: data[0] });
  } catch (err) {
    console.error('Book Appointment Error:', err);
    return res.status(500).json({ error: 'Failed to book appointment.' });
  }
};

// POST /api/appointments/:id/feedback  { wait_minutes, outcome, rating, comments }
// After a visit, the patient reports what actually happened. This is data
// ArogyaConnect collects itself (no hospital publishes it).
const OUTCOMES = ['treated', 'referred_elsewhere', 'admitted', 'other'];

const submitFeedback = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { wait_minutes, outcome, rating, comments } = req.body || {};
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid appointment.' });
    if (outcome && !OUTCOMES.includes(outcome)) return res.status(400).json({ error: 'Invalid outcome.' });
    const wait = wait_minutes === '' || wait_minutes == null ? null : Number(wait_minutes);
    if (wait != null && (!Number.isInteger(wait) || wait < 0 || wait > 1440)) return res.status(400).json({ error: 'Wait time must be between 0 and 1440 minutes.' });
    const stars = rating == null || rating === '' ? null : Number(rating);
    if (stars != null && (!Number.isInteger(stars) || stars < 1 || stars > 5)) return res.status(400).json({ error: 'Rating must be 1 to 5.' });

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: appt, error: findErr } = await supabase
      .from('appointments').select('id, patient_email, appointment_date').eq('id', id).maybeSingle();
    if (findErr) return res.status(500).json({ error: 'Could not load the appointment.' });
    // Only the patient who booked it can give feedback, and only after the visit time.
    if (!appt || appt.patient_email !== req.user.email) return res.status(404).json({ error: 'Appointment not found.' });
    if (new Date(appt.appointment_date) > new Date()) return res.status(400).json({ error: 'You can give feedback after the visit.' });

    const { data, error } = await supabase.from('visit_feedback').upsert({
      appointment_id: id,
      wait_minutes: wait,
      outcome: outcome || null,
      rating: stars,
      comments: typeof comments === 'string' ? comments.slice(0, 1000) : null,
    }, { onConflict: 'appointment_id' }).select().single();
    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ message: 'Thank you for your feedback.', feedback: data });
  } catch (err) {
    console.error('Feedback Error:', err);
    return res.status(500).json({ error: 'Failed to save feedback.' });
  }
};

module.exports = {
  getMyAppointments,
  submitFeedback,
  bookAppointment
};
