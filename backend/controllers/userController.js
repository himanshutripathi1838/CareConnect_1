import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import validator from "validator";
import userModel from "../models/userModel.js";
import doctorModel from "../models/doctorModel.js";
import appointmentModel from "../models/appointmentModel.js";
import { v2 as cloudinary } from 'cloudinary'
import stripe from "stripe";
import razorpay from 'razorpay';
import crypto from 'crypto'

const isConfiguredSecret = (value) => {
    if (!value) return false

    const normalizedValue = value.trim()

    if (!normalizedValue) return false

    return ![
        'here',
        'your_',
        'placeholder',
        '------'
    ].some((token) => normalizedValue.toLowerCase().includes(token))
}

const getCurrency = () => (process.env.CURRENCY || 'INR').trim().toUpperCase()

const isStripeConfigured = () => isConfiguredSecret(process.env.STRIPE_SECRET_KEY)
const isRazorpayConfigured = () =>
    isConfiguredSecret(process.env.RAZORPAY_KEY_ID) && isConfiguredSecret(process.env.RAZORPAY_KEY_SECRET)

const getStripeInstance = () => {
    if (!isStripeConfigured()) return null
    return new stripe(process.env.STRIPE_SECRET_KEY.trim())
}

const getRazorpayInstance = () => {
    if (!isRazorpayConfigured()) return null

    return new razorpay({
        key_id: process.env.RAZORPAY_KEY_ID.trim(),
        key_secret: process.env.RAZORPAY_KEY_SECRET.trim(),
    })
}

const getFrontendBaseUrl = (req) => {
    const headerOrigin = req.headers.origin
    const headerReferer = req.headers.referer
    const envFrontendUrl = process.env.FRONTEND_URL
    const fallbackFrontendUrl = 'http://localhost:5173'

    if (headerOrigin) return headerOrigin
    if (headerReferer) {
        try {
            return new URL(headerReferer).origin
        } catch (error) {
            console.log('Unable to parse referer URL', error.message)
        }
    }
    return envFrontendUrl || fallbackFrontendUrl
}

const getAppointmentForUser = async (appointmentId, userId) => {
    const appointmentData = await appointmentModel.findById(appointmentId)

    if (!appointmentData) {
        return { ok: false, message: 'Appointment not found' }
    }

    if (appointmentData.userId !== userId) {
        return { ok: false, message: 'Unauthorized action' }
    }

    if (appointmentData.cancelled) {
        return { ok: false, message: 'Appointment is cancelled' }
    }

    return { ok: true, appointmentData }
}

// API to register user
const registerUser = async (req, res) => {

    try {
        const { name, email, password } = req.body;

        // checking for all data to register user
        if (!name || !email || !password) {
            return res.json({ success: false, message: 'Missing Details' })
        }

        // validating email format
        if (!validator.isEmail(email)) {
            return res.json({ success: false, message: "Please enter a valid email" })
        }

        // validating strong password
        if (password.length < 8) {
            return res.json({ success: false, message: "Please enter a strong password" })
        }

        // hashing user password
        const salt = await bcrypt.genSalt(10); // the more no. round the more time it will take
        const hashedPassword = await bcrypt.hash(password, salt)

        const userData = {
            name,
            email,
            password: hashedPassword,
        }

        const newUser = new userModel(userData)
        const user = await newUser.save()
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET)

        res.json({ success: true, token })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to login user
const loginUser = async (req, res) => {

    try {
        const { email, password } = req.body;
        const user = await userModel.findOne({ email })

        if (!user) {
            return res.json({ success: false, message: "User does not exist" })
        }

        const isMatch = await bcrypt.compare(password, user.password)

        if (isMatch) {
            const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET)
            res.json({ success: true, token })
        }
        else {
            res.json({ success: false, message: "Invalid credentials" })
        }
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to get user profile data
const getProfile = async (req, res) => {

    try {
        const { userId } = req.body
        const userData = await userModel.findById(userId).select('-password')

        res.json({ success: true, userData })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to update user profile
const updateProfile = async (req, res) => {

    try {

        const { userId, name, phone, address, dob, gender } = req.body
        const imageFile = req.file

        if (!name || !phone || !dob || !gender) {
            return res.json({ success: false, message: "Data Missing" })
        }

        await userModel.findByIdAndUpdate(userId, { name, phone, address: JSON.parse(address), dob, gender })

        if (imageFile) {

            // upload image to cloudinary
            const imageUpload = await cloudinary.uploader.upload(imageFile.path, { resource_type: "image" })
            const imageURL = imageUpload.secure_url

            await userModel.findByIdAndUpdate(userId, { image: imageURL })
        }

        res.json({ success: true, message: 'Profile Updated' })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to book appointment 
const bookAppointment = async (req, res) => {

    try {

        const { userId, docId, slotDate, slotTime } = req.body
        const docData = await doctorModel.findById(docId).select("-password")

        if (!docData.available) {
            return res.json({ success: false, message: 'Doctor Not Available' })
        }

        let slots_booked = docData.slots_booked

        // checking for slot availablity 
        if (slots_booked[slotDate]) {
            if (slots_booked[slotDate].includes(slotTime)) {
                return res.json({ success: false, message: 'Slot Not Available' })
            }
            else {
                slots_booked[slotDate].push(slotTime)
            }
        } else {
            slots_booked[slotDate] = []
            slots_booked[slotDate].push(slotTime)
        }

        const userData = await userModel.findById(userId).select("-password")

        delete docData.slots_booked

        const appointmentData = {
            userId,
            docId,
            userData,
            docData,
            amount: docData.fees,
            slotTime,
            slotDate,
            date: Date.now()
        }

        const newAppointment = new appointmentModel(appointmentData)
        await newAppointment.save()

        // save new slots data in docData
        await doctorModel.findByIdAndUpdate(docId, { slots_booked })

        res.json({ success: true, message: 'Appointment Booked' })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }

}

// API to cancel appointment
const cancelAppointment = async (req, res) => {
    try {

        const { userId, appointmentId } = req.body

        if (!appointmentId) {
            return res.json({ success: false, message: 'Appointment ID is required' })
        }

        const appointmentData = await appointmentModel.findById(appointmentId)

        if (!appointmentData) {
            return res.json({ success: false, message: 'Appointment not found' })
        }

        // verify appointment user 
        if (appointmentData.userId !== userId) {
            return res.json({ success: false, message: 'Unauthorized action' })
        }

        if (appointmentData.cancelled) {
            return res.json({ success: false, message: 'Appointment already cancelled' })
        }

        await appointmentModel.findByIdAndUpdate(appointmentId, { cancelled: true })

        // releasing doctor slot 
        const { docId, slotDate, slotTime } = appointmentData

        const doctorData = await doctorModel.findById(docId)

        if (!doctorData) {
            return res.json({ success: true, message: 'Appointment Cancelled' })
        }

        let slots_booked = { ...doctorData.slots_booked }

        if (slots_booked[slotDate]) {
            slots_booked[slotDate] = slots_booked[slotDate].filter(e => e !== slotTime)

            if (slots_booked[slotDate].length === 0) {
                delete slots_booked[slotDate]
            }
        }

        await doctorModel.findByIdAndUpdate(docId, { slots_booked })

        res.json({ success: true, message: 'Appointment Cancelled' })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to get user appointments for frontend my-appointments page
const listAppointment = async (req, res) => {
    try {

        const { userId } = req.body
        const appointments = await appointmentModel.find({ userId })

        res.json({ success: true, appointments })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to make payment of appointment using razorpay
const paymentRazorpay = async (req, res) => {
    try {

        const { appointmentId, userId } = req.body
        const appointmentResult = await getAppointmentForUser(appointmentId, userId)

        if (!appointmentResult.ok) {
            return res.json({ success: false, message: appointmentResult.message })
        }

        const { appointmentData } = appointmentResult

        if (appointmentData.payment) {
            return res.json({ success: false, message: 'Appointment is already paid' })
        }

        if (!isRazorpayConfigured()) {
            return res.json({
                success: true,
                isDemo: true,
                order: {
                    id: `demo_order_${appointmentId}`,
                    amount: appointmentData.amount * 100,
                    currency: getCurrency(),
                    receipt: appointmentId,
                },
                message: 'Demo Razorpay payment is enabled because gateway keys are not configured'
            })
        }

        const razorpayInstance = getRazorpayInstance()

        // creating options for razorpay payment
        const options = {
            amount: appointmentData.amount * 100,
            currency: getCurrency(),
            receipt: appointmentId,
        }

        // creation of an order
        const order = await razorpayInstance.orders.create(options)

        res.json({
            success: true,
            order,
            keyId: process.env.RAZORPAY_KEY_ID.trim(),
        })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to verify payment of razorpay
const verifyRazorpay = async (req, res) => {
    try {
        const { userId, appointmentId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body

        if (!isRazorpayConfigured()) {
            const appointmentResult = await getAppointmentForUser(appointmentId, userId)

            if (!appointmentResult.ok) {
                return res.json({ success: false, message: appointmentResult.message })
            }

            await appointmentModel.findByIdAndUpdate(appointmentId, { payment: true })
            return res.json({ success: true, message: 'Demo payment successful' })
        }

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.json({ success: false, message: 'Incomplete Razorpay payment details' })
        }

        const razorpayInstance = getRazorpayInstance()

        const expectedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex')

        if (expectedSignature !== razorpay_signature) {
            return res.json({ success: false, message: 'Invalid Razorpay payment signature' })
        }

        const paymentInfo = await razorpayInstance.payments.fetch(razorpay_payment_id)

        if (!['authorized', 'captured'].includes(paymentInfo.status)) {
            return res.json({ success: false, message: 'Payment Failed' })
        }

        const orderInfo = await razorpayInstance.orders.fetch(razorpay_order_id)
        const paidAppointmentId = orderInfo.receipt
        const appointmentResult = await getAppointmentForUser(paidAppointmentId, userId)

        if (!appointmentResult.ok) {
            return res.json({ success: false, message: appointmentResult.message })
        }

        await appointmentModel.findByIdAndUpdate(paidAppointmentId, { payment: true })
        res.json({ success: true, message: "Payment Successful" })
    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

// API to make payment of appointment using Stripe
const paymentStripe = async (req, res) => {
    try {

        const { appointmentId, userId } = req.body
        const appointmentResult = await getAppointmentForUser(appointmentId, userId)

        if (!appointmentResult.ok) {
            return res.json({ success: false, message: appointmentResult.message })
        }

        const { appointmentData } = appointmentResult

        if (appointmentData.payment) {
            return res.json({ success: false, message: 'Appointment is already paid' })
        }

        const frontendBaseUrl = getFrontendBaseUrl(req)

        if (!frontendBaseUrl) {
            return res.json({ success: false, message: 'Frontend URL is missing for Stripe redirect' })
        }

        if (!isStripeConfigured()) {
            return res.json({
                success: true,
                isDemo: true,
                session_url: `${frontendBaseUrl}/verify?success=true&appointmentId=${appointmentData._id}&session_id=demo_session_${appointmentData._id}&demo=true`,
                message: 'Demo Stripe payment is enabled because gateway keys are not configured'
            })
        }

        const stripeInstance = getStripeInstance()
        const currency = getCurrency().toLowerCase()

        const line_items = [{
            price_data: {
                currency,
                product_data: {
                    name: "Appointment Fees"
                },
                unit_amount: appointmentData.amount * 100
            },
            quantity: 1
        }]

        const session = await stripeInstance.checkout.sessions.create({
            success_url: `${frontendBaseUrl}/verify?success=true&appointmentId=${appointmentData._id}&session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${frontendBaseUrl}/verify?success=false&appointmentId=${appointmentData._id}`,
            line_items: line_items,
            mode: 'payment',
            metadata: {
                appointmentId: appointmentData._id.toString(),
                userId
            }
        })

        res.json({ success: true, session_url: session.url });

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

const verifyStripe = async (req, res) => {
    try {

        const { appointmentId, success, sessionId, userId, demo } = req.body

        if (success !== "true") {
            return res.json({ success: false, message: 'Payment Failed or Cancelled' })
        }

        if (!sessionId) {
            return res.json({ success: false, message: 'Stripe session is missing' })
        }

        const appointmentResult = await getAppointmentForUser(appointmentId, userId)

        if (!appointmentResult.ok) {
            return res.json({ success: false, message: appointmentResult.message })
        }

        if (!isStripeConfigured() || demo === true || demo === 'true' || sessionId.startsWith('demo_session_')) {
            await appointmentModel.findByIdAndUpdate(appointmentId, { payment: true })
            return res.json({ success: true, message: 'Demo payment successful' })
        }

        const stripeInstance = getStripeInstance()
        const session = await stripeInstance.checkout.sessions.retrieve(sessionId)

        if (session.payment_status !== 'paid') {
            return res.json({ success: false, message: 'Stripe payment is not completed yet' })
        }

        if (session.metadata?.appointmentId !== appointmentId) {
            return res.json({ success: false, message: 'Stripe session does not match this appointment' })
        }

        await appointmentModel.findByIdAndUpdate(appointmentId, { payment: true })
        return res.json({ success: true, message: 'Payment Successful' })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }

}

// API to get video call details for a user appointment
const getVideoCallAccess = async (req, res) => {
    try {

        const { userId } = req.body
        const { appointmentId } = req.params
        const appointmentData = await appointmentModel.findById(appointmentId)

        if (!appointmentData) {
            return res.json({ success: false, message: 'Appointment not found' })
        }

        if (appointmentData.userId !== userId) {
            return res.json({ success: false, message: 'Unauthorized action' })
        }

        if (appointmentData.cancelled) {
            return res.json({ success: false, message: 'Cancelled appointment does not support video call' })
        }

        const roomName = `prescripto-${appointmentData._id}`

        res.json({
            success: true,
            callData: {
                roomName,
                roomUrl: `https://meet.jit.si/${roomName}`,
                participantName: appointmentData.userData.name,
                doctorName: appointmentData.docData.name,
                slotDate: appointmentData.slotDate,
                slotTime: appointmentData.slotTime
            }
        })

    } catch (error) {
        console.log(error)
        res.json({ success: false, message: error.message })
    }
}

export {
    loginUser,
    registerUser,
    getProfile,
    updateProfile,
    bookAppointment,
    listAppointment,
    cancelAppointment,
    paymentRazorpay,
    verifyRazorpay,
    paymentStripe,
    verifyStripe,
    getVideoCallAccess
}
