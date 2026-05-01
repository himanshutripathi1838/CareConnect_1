import axios from 'axios'
import React, { useContext, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { DoctorContext } from '../../context/DoctorContext'
import { toast } from 'react-toastify'

const VideoCall = () => {

    const { appointmentId } = useParams()
    const navigate = useNavigate()
    const { backendUrl, dToken } = useContext(DoctorContext)

    const [callData, setCallData] = useState(null)
    const [loading, setLoading] = useState(true)

    const loadCallData = async () => {
        try {
            const { data } = await axios.get(backendUrl + `/api/doctor/video-call/${appointmentId}`, { headers: { dToken } })

            if (data.success) {
                setCallData(data.callData)
            } else {
                toast.error(data.message)
                navigate('/doctor-appointments')
            }
        } catch (error) {
            console.log(error)
            toast.error(error.message)
            navigate('/doctor-appointments')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (!dToken) {
            navigate('/')
            return
        }

        if (appointmentId) {
            loadCallData()
        }
    }, [appointmentId, dToken])

    if (loading) {
        return (
            <div className='w-full min-h-[70vh] flex items-center justify-center'>
                <div className="w-20 h-20 border-4 border-gray-300 border-t-4 border-t-primary rounded-full animate-spin"></div>
            </div>
        )
    }

    return callData ? (
        <div className='w-full p-5'>
            <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5'>
                <div>
                    <p className='text-2xl font-semibold text-gray-800'>Doctor Video Call</p>
                    <p className='text-sm text-gray-500'>Patient: {callData.patientName}</p>
                    <p className='text-sm text-gray-500'>Schedule: {callData.slotDate} | {callData.slotTime}</p>
                </div>
                <div className='flex gap-3'>
                    <a href={callData.roomUrl} target='_blank' rel='noreferrer' className='border border-primary text-primary px-5 py-2 rounded-full'>Open in New Tab</a>
                    <button onClick={() => navigate('/doctor-appointments')} className='bg-primary text-white px-5 py-2 rounded-full'>Back</button>
                </div>
            </div>
            <iframe
                title='Doctor Video Call'
                src={callData.roomUrl}
                allow='camera; microphone; fullscreen; display-capture'
                className='w-full h-[75vh] rounded-2xl border bg-white'
            />
        </div>
    ) : null
}

export default VideoCall
